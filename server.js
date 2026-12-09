# Exported from Render on 2026-12-07T06:08:42Z
version: "1"
projects:
- name: My project
  environments:
  - name: Production
    services:
    - type: web
      name: bazarak
      runtime: static
      repo: https://github.com/mtawfiq090/bazarak
      staticPublishPath: .
      autoDeployTrigger: commit
