terraform {
  required_version = ">= 1.6.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }

  # Default: local backend (strictly ₹0; gitignored via .gitignore).
  # Remote state options (uncomment ONLY one when onboarding team/multi-env):
  #
  # Option A — GCS bucket (Always Free 5 GB in us-east1 / us-west1 / us-central1):
  # backend "gcs" {
  #   bucket = "astrasai-tfstate-REPLACE_ME"
  #   prefix = "cloud-run/default"
  # }
  #
  # Option B — HCP Terraform Free Tier (up to 500 managed resources, ₹0):
  # cloud {
  #   organization = "REPLACE_ME"
  #   workspaces {
  #     name = "astrasai-staging"
  #   }
  # }
}

provider "google" {
  project = var.project_id
  region  = var.region
}
