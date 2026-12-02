FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ANSIBLE_CONFIG=/etc/ansible/ansible.cfg

RUN apt-get update && apt-get install -y --no-install-recommends \
    openssh-client \
    sshpass \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir --default-timeout=120 --retries=8 ansible-core==2.17.6 fastapi==0.115.6 uvicorn==0.34.0

WORKDIR /etc/ansible
COPY ansible.cfg /etc/ansible/ansible.cfg
COPY inventory /etc/ansible/inventory
COPY group_vars /etc/ansible/group_vars
COPY roles /etc/ansible/roles
COPY playbooks /etc/ansible/playbooks
COPY worker.py /etc/ansible/worker.py
COPY entrypoint.sh /usr/local/bin/entrypoint.sh

RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh && chmod +x /usr/local/bin/entrypoint.sh \
    && mkdir -p /etc/healthcheckops/ssh /var/log/healthcheckops-ansible

EXPOSE 8090
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
