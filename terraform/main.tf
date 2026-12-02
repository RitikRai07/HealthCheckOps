# Canonical Ubuntu 24.04 LTS (Noble Numbat) AMD64 HVM SSD AMI
data "aws_ami" "ubuntu_24_04" {
  most_recent = true
  owners      = ["099720109947"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

# 1. VPC & Networking
resource "aws_vpc" "healthcheck_vpc" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name = "${var.project_name}-vpc"
  }
}

resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.healthcheck_vpc.id

  tags = {
    Name = "${var.project_name}-igw"
  }
}

resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.healthcheck_vpc.id
  cidr_block              = var.public_subnet_cidr
  availability_zone       = var.availability_zone
  map_public_ip_on_launch = true

  tags = {
    Name = "${var.project_name}-public-subnet"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.healthcheck_vpc.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw.id
  }

  tags = {
    Name = "${var.project_name}-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# 2. Security Groups (least-privilege between controller and managed node)
resource "aws_security_group" "controller_sg" {
  name        = "${var.project_name}-controller-sg"
  description = "Security group for Monitoring & Automation Controller (Nagios + Puppet Server + Ansible)"
  vpc_id      = aws_vpc.healthcheck_vpc.id

  ingress {
    description = "Admin SSH"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  ingress {
    description = "Nagios Web UI HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  ingress {
    description = "Nagios Web UI HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  ingress {
    description = "Puppet Server catalog port from VPC"
    from_port   = 8140
    to_port     = 8140
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }

  egress {
    description = "Allow outbound package updates and AWS/monitoring traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-controller-sg"
  }
}

resource "aws_security_group" "managed_sg" {
  name        = "${var.project_name}-managed-sg"
  description = "Security group for Managed Ubuntu Application Server (Apache + Puppet Agent + NRPE)"
  vpc_id      = aws_vpc.healthcheck_vpc.id

  ingress {
    description = "Public Apache HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "Public Apache HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description     = "SSH from Controller SG (Ansible automation)"
    from_port       = 22
    to_port         = 22
    protocol        = "tcp"
    security_groups = [aws_security_group.controller_sg.id]
  }

  ingress {
    description = "Admin SSH"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  ingress {
    description     = "Nagios NRPE probes from Controller SG"
    from_port       = 5666
    to_port         = 5666
    protocol        = "tcp"
    security_groups = [aws_security_group.controller_sg.id]
  }

  ingress {
    description     = "ICMP ping health check from Controller SG"
    from_port       = -1
    to_port         = -1
    protocol        = "icmp"
    security_groups = [aws_security_group.controller_sg.id]
  }

  egress {
    description = "Allow outbound package installs and Puppet Server communication"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-managed-sg"
  }
}

# 3. EC2 Instances
resource "aws_instance" "controller" {
  ami                         = data.aws_ami.ubuntu_24_04.id
  instance_type               = var.controller_instance_type
  subnet_id                   = aws_subnet.public.id
  vpc_security_group_ids      = [aws_security_group.controller_sg.id]
  key_name                    = var.ssh_key_name
  associate_public_ip_address = true

  root_block_device {
    volume_size = 25
    volume_type = "gp3"
  }

  tags = {
    Name = "hc-ctrl-01"
    Role = "Monitoring-Automation-Controller"
  }
}

resource "aws_instance" "managed_app" {
  ami                         = data.aws_ami.ubuntu_24_04.id
  instance_type               = var.managed_instance_type
  subnet_id                   = aws_subnet.public.id
  vpc_security_group_ids      = [aws_security_group.managed_sg.id]
  key_name                    = var.ssh_key_name
  associate_public_ip_address = true

  root_block_device {
    volume_size = 20
    volume_type = "gp3"
  }

  tags = {
    Name = "hc-app-01"
    Role = "Managed-Apache-Server"
  }
}

# 4. Generate Ansible Inventory from Terraform Outputs
resource "local_file" "ansible_inventory" {
  filename = "${path.module}/../ansible/inventory.ini"
  content = templatefile("${path.module}/templates/ansible_inventory.tftpl", {
    controller_public_ip  = aws_instance.controller.public_ip
    controller_private_ip = aws_instance.controller.private_ip
    managed_public_ip     = aws_instance.managed_app.public_ip
    managed_private_ip    = aws_instance.managed_app.private_ip
    ssh_private_key_path  = var.ssh_private_key_path
  })
}
