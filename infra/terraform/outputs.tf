output "cloud_run_url" {
  description = "HTTPS endpoint for the FastAPI Cloud Run service."
  value       = google_cloud_run_v2_service.backend.uri
}

output "service_name" {
  description = "Cloud Run service name."
  value       = google_cloud_run_v2_service.backend.name
}

output "deployer_service_account_email" {
  description = "Least-privilege CI deployer service account email."
  value       = google_service_account.deployer.email
}

output "artifact_registry_repo" {
  description = "Artifact Registry Docker repository ID."
  value       = google_artifact_registry_repository.backend.repository_id
}
