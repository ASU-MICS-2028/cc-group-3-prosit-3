---
title: Cloud foundations (map)
tags: [process]
source: index of the notes below
---

Definitions, service and deployment models, virtualization, containers, storage, networking, IaC, CI/CD, events.

**Taught or given**

- A VM can be shipped as an appliance, but CPU architecture still matters

- Add a human testing stage where a teammate uses the app like a real user and logs issues

- Big data is described by Volume, Velocity, Variety (and Veracity)

- Block, object and file storage serve different jobs

- Choose SQL for fixed-schema data and NoSQL or object storage for flexible data, and justify it

- Choosing a service model - time to market and data sensitivity

- CI/CD pipeline shape - build, test, scan, approval-gated deploy

- Cloud work builds on operating systems and networking basics

- Containers are lighter than VMs because they share the host kernel instead of bundling an OS

- Containers fix the "works on my machine" dependency problem

- DevOps joins software development and IT operations

- Docker core concepts: image, container, Dockerfile, registry

- Dockerfile pattern - copy manifests first, install, then copy code, run as non-root

- Five essential characteristics of cloud computing

- Geography-aware networking and CDNs

- git push over HTTPS needs a token or SSH key, not your password

- History of computing - heavy lifting keeps moving to the provider

- IaaS, PaaS, SaaS - control versus convenience

- Immutable infrastructure: replace the image, never patch a running container

- In-memory data in a container is lost on restart; make it persistent

- Inside a container, localhost is the container itself

- Mix service models per component, not one for the whole system

- NIST definition of cloud computing (SP 800-145)

- Public, private, hybrid and community cloud

- Publish one event, let independent functions react

- Pull-request checks then image build then rolling refresh

- Rehearse 10-15 minutes timed, and record a backup demo under 5 minutes

- Services find each other by Kubernetes DNS name, not IP

- Structured, semi-structured and unstructured data need different stores

- TCP is reliable, UDP is fast and lossy, QUIC is Google's newer transport

- Terraform workflow - init, plan, apply; import or destroy pre-existing resources

- Tests pass locally but fail in CI - look for environment differences

- Turn a manual setup script into cloud-init

- Use managed payment APIs and keep payments as a separate service

- Verify CLI access with one identity check per provider

- [Virtualization turns physical resources into virtual ones; a hypervisor manages the VMs](virtualization-and-hypervisor.md)

- VPC layout - two public and two private subnets across two AZs

## Related
- Lectures by week (map)

- SmartCity Accra brief and our scope (map)

- Labs 0–14 (map)

- Course facts (map)
