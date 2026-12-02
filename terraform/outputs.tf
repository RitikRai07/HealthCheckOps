output "vpc_id" {
  description = "HealthCheckOps VPC ID"
  value       = aws_vpc.healthcheck_vpc.id
}

output "public_subnet_id" {
  description = "HealthCheckOps public subnet ID"
  value       = aws_subnet.public.id
}

output "controller_public_ip" {
  description = "Public IP of hc-ctrl-01 (Nagios + Puppet Server + Ansible)"
  value       = aws_instance.controller.public_ip
}

output "controller_private_ip" {
  description = "Private IP of hc-ctrl-01 inside the VPC"
  value       = aws_instance.controller.private_ip
}

output "managed_app_public_ip" {
  description = "Public IP of hc-app-01 (Managed Apache Server)"
  value       = aws_instance.managed_app.public_ip
}

output "managed_app_private_ip" {
  description = "Private IP of hc-app-01 inside the VPC"
  value       = aws_instance.managed_app.private_ip
}

output "nagios_web_url" {
  description = "Expected Nagios Core Web UI URL after provisioning"
  value       = "http://${aws_instance.controller.public_ip}/nagios"
}

output "managed_app_url" {
  description = "Expected Apache Web App URL after Puppet configuration"
  value       = "http://${aws_instance.managed_app.public_ip}/"
}

output "ansible_inventory_path" {
  description = "Generated Ansible inventory path"
  value       = local_file.ansible_inventory.filename
}
