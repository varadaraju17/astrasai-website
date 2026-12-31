# Astras AI — Terraform Blueprint (`infra/terraform/`)

> **Status:** Validate-only blueprint (no automatic `terraform apply` on push).  
> **Scope:** GCP APIs, least-privilege CI deployer service account, Artifact Registry cleanup policy, and Cloud Run v2 service matching the existing free-tier profile (`512Mi`, `min=0`, `max=3/5`, `concurrency=64`, `timeout=60s`).

## Why No Vercel / Upstash / Secrets Here?
- **Vercel** stays managed via Git integration + `vercel.json`.
- **Upstash** and **AI provider keys** stay in secret env vars / Secret Manager — **never** in `.tfvars` or Git.
- **CI deploys** (`gcloud run deploy --source backend`) own revision images & traffic shifting (`lifecycle.ignore_changes`), so Terraform never fights canary deploys.

## State Backend Options (₹0)
1. **Default — Local state (strictly ₹0):** Already gitignored via `.gitignore` (`*.tfstate*`, `.terraform/`). Best for solo operator use.
2. **HCP Terraform Free Tier (₹0, up to 500 resources):** Remote state & locking with zero bucket setup. Uncomment the `cloud {}` block in `versions.tf`.
3. **GCS Bucket:** Free within GCP's Always Free 5 GB limit in `us-east1`, `us-west1`, or `us-central1` (tiny state files in `asia-south1` cost pennies/month). Uncomment `backend "gcs"` in `versions.tf`.

## Safe Validation (No Cloud Changes)
```bash
cd infra/terraform
terraform fmt -check -recursive
terraform init -backend=false
terraform validate
```

## Importing Existing `astras-ai-main` Resources (Zero Recreation)
Run `terraform plan` immediately after importing to confirm zero destructive changes before ever running `apply`:
```bash
terraform init
terraform import -var-file=environments/prod.tfvars \
  google_cloud_run_v2_service.backend \
  projects/astras-ai-main/locations/asia-south1/services/astrasai-backend

terraform import -var-file=environments/prod.tfvars \
  google_artifact_registry_repository.backend \
  projects/astras-ai-main/locations/asia-south1/repositories/cloud-run-source-deploy

terraform plan -var-file=environments/prod.tfvars
```

## Customer-Isolated / Shield Pilot Environments
Copy `environments/staging.tfvars` to `environments/pilot-<name>.tfvars.local` (gitignored), change `project_id`, `region`, and `service_name`, and run `terraform plan` first.
