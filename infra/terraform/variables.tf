variable "project_id" {
  description = "Google Cloud / Firebase project ID (e.g., astras-ai-staging or astras-ai-main)."
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]$", var.project_id))
    error_message = "project_id must be a valid lowercase GCP project ID."
  }
}

variable "region" {
  description = "GCP region for Cloud Run and Artifact Registry."
  type        = string
  default     = "asia-south1"
}

variable "environment" {
  description = "Logical environment label."
  type        = string

  validation {
    condition     = contains(["staging", "prod", "pilot"], var.environment)
    error_message = "environment must be one of: staging, prod, pilot."
  }
}

variable "service_name" {
  description = "Cloud Run service name for the FastAPI backend."
  type        = string
  default     = "astrasai-backend"
}

variable "artifact_repo_id" {
  description = "Artifact Registry Docker repository ID."
  type        = string
  default     = "cloud-run-source-deploy"
}

variable "deployer_sa_id" {
  description = "Least-privilege service account ID used by GitHub Actions deploys."
  type        = string
  default     = "astrasai-ci-deployer"
}

variable "container_image" {
  description = "Initial container image URI (CI deploys update this via gcloud; ignored after bootstrap)."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "memory" {
  description = "Cloud Run container memory limit."
  type        = string
  default     = "512Mi"
}

variable "cpu" {
  description = "Cloud Run container CPU limit."
  type        = string
  default     = "1"
}

variable "min_instances" {
  description = "Minimum Cloud Run instances (0 keeps idle cost at ₹0)."
  type        = number
  default     = 0

  validation {
    condition     = var.min_instances >= 0 && var.min_instances <= 2
    error_message = "min_instances must be between 0 and 2 to guard against accidental billing."
  }
}

variable "max_instances" {
  description = "Maximum Cloud Run instances (cap to protect free-tier headroom)."
  type        = number
  default     = 5

  validation {
    condition     = var.max_instances >= 1 && var.max_instances <= 10
    error_message = "max_instances must be between 1 and 10."
  }
}

variable "concurrency" {
  description = "Maximum concurrent requests per container instance."
  type        = number
  default     = 64
}

variable "timeout_seconds" {
  description = "Request timeout in seconds."
  type        = number
  default     = 60
}

variable "allow_unauthenticated" {
  description = "Expose Cloud Run HTTPS endpoint publicly (FastAPI enforces X-Internal-Secret on protected routes)."
  type        = bool
  default     = true
}

variable "manage_existing_apis" {
  description = "Enable required GCP APIs (never disable on destroy)."
  type        = bool
  default     = true
}
