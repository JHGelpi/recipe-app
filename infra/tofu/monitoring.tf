# NFR-15 (ADR-0035): Google checks the public site from outside and emails when it is down.
# It watches the hostname, not a machine, so it follows production wherever that runs.
variable "alert_email" {
  type        = string
  sensitive   = true
  description = "Where down and recovered notices go. No default: it is never committed."
}

locals {
  # Each body must hold its text: a 200 from something else (a Cloudflare page) is not healthy.
  uptime_checks = {
    api     = { path = "/api/health", contains = "\"ok\":true" } # tunnel, proxy, API, database
    sign_in = { path = "/auth/health", contains = "GoTrue" }     # the sign-in service
  }
}

resource "google_project_service" "monitoring" {
  service            = "monitoring.googleapis.com"
  disable_on_destroy = false
}

resource "google_monitoring_uptime_check_config" "app" {
  for_each     = local.uptime_checks
  display_name = "Dishkept ${each.key}"
  timeout      = "10s"
  period       = "60s"
  # The fewest Google allows (three), to stay well inside the free executions.
  selected_regions = ["USA_IOWA", "USA_OREGON", "USA_VIRGINIA"]

  http_check {
    path         = each.value.path
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }
  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.project
      host       = "${var.hostname}.${var.domain}"
    }
  }
  content_matchers {
    content = each.value.contains
    matcher = "CONTAINS_STRING"
  }
  depends_on = [google_project_service.monitoring]
}

resource "google_monitoring_notification_channel" "email" {
  display_name = "Dishkept health email"
  type         = "email"
  labels = {
    email_address = var.alert_email
  }
  depends_on = [google_project_service.monitoring]
}

resource "google_monitoring_alert_policy" "down" {
  display_name          = "Dishkept is down"
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.id]

  dynamic "conditions" {
    for_each = google_monitoring_uptime_check_config.app
    content {
      display_name = "${conditions.value.display_name} failing"
      condition_threshold {
        filter = join(" AND ", [
          "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\"",
          "resource.type=\"uptime_url\"",
          "metric.labels.check_id=\"${conditions.value.uptime_check_id}\"",
        ])
        # More than one region failing, for 5 minutes: one region's bad route isn't an outage.
        comparison      = "COMPARISON_GT"
        threshold_value = 1
        duration        = "300s"
        aggregations {
          alignment_period     = "1200s"
          per_series_aligner   = "ALIGN_NEXT_OLDER"
          cross_series_reducer = "REDUCE_COUNT_FALSE"
          group_by_fields      = ["resource.label.host"]
        }
        trigger {
          count = 1
        }
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content   = "https://${var.hostname}.${var.domain} is failing its health check. On the machine running production: `corepack pnpm prod:status`, then `corepack pnpm prod:logs` (docs/RUNBOOK.md, Uptime alerts)."
  }
}
