# Webhook event and action inventory

The exported emitter table in @octokit/webhooks 14.2.0 contains 323 registration names. In each row, a bare subscription listens to the event; action suffixes form names such as `pull_request.opened`. Use the upstream payload mapping for narrowing, and preserve `onAny` and `onError` independently. The SDK’s table is a release snapshot.

[Webhook binding](../../src/octokit/webhooks/README.md) · [Published event names](https://unpkg.com/@octokit/webhooks@14.2.0/dist-src/generated/webhook-names.js)

| Event | Bare subscription | Action suffixes |
| --- | --- | --- |
| `branch_protection_configuration` | yes | `disabled`, `enabled` |
| `branch_protection_rule` | yes | `created`, `deleted`, `edited` |
| `check_run` | yes | `completed`, `created`, `requested_action`, `rerequested` |
| `check_suite` | yes | `completed`, `requested`, `rerequested` |
| `code_scanning_alert` | yes | `appeared_in_branch`, `closed_by_user`, `created`, `fixed`, `reopened`, `reopened_by_user` |
| `commit_comment` | yes | `created` |
| `create` | yes | — |
| `custom_property` | yes | `created`, `deleted`, `promote_to_enterprise`, `updated` |
| `custom_property_values` | yes | `updated` |
| `delete` | yes | — |
| `dependabot_alert` | yes | `auto_dismissed`, `auto_reopened`, `created`, `dismissed`, `fixed`, `reintroduced`, `reopened` |
| `deploy_key` | yes | `created`, `deleted` |
| `deployment` | yes | `created` |
| `deployment_protection_rule` | yes | `requested` |
| `deployment_review` | yes | `approved`, `rejected`, `requested` |
| `deployment_status` | yes | `created` |
| `discussion` | yes | `answered`, `category_changed`, `closed`, `created`, `deleted`, `edited`, `labeled`, `locked`, `pinned`, `reopened`, `transferred`, `unanswered`, `unlabeled`, `unlocked`, `unpinned` |
| `discussion_comment` | yes | `created`, `deleted`, `edited` |
| `fork` | yes | — |
| `github_app_authorization` | yes | `revoked` |
| `gollum` | yes | — |
| `installation` | yes | `created`, `deleted`, `new_permissions_accepted`, `suspend`, `unsuspend` |
| `installation_repositories` | yes | `added`, `removed` |
| `installation_target` | yes | `renamed` |
| `issue_comment` | yes | `created`, `deleted`, `edited` |
| `issue_dependencies` | yes | `blocked_by_added`, `blocked_by_removed`, `blocking_added`, `blocking_removed` |
| `issues` | yes | `assigned`, `closed`, `deleted`, `demilestoned`, `edited`, `labeled`, `locked`, `milestoned`, `opened`, `pinned`, `reopened`, `transferred`, `typed`, `unassigned`, `unlabeled`, `unlocked`, `unpinned`, `untyped` |
| `label` | yes | `created`, `deleted`, `edited` |
| `marketplace_purchase` | yes | `cancelled`, `changed`, `pending_change`, `pending_change_cancelled`, `purchased` |
| `member` | yes | `added`, `edited`, `removed` |
| `membership` | yes | `added`, `removed` |
| `merge_group` | yes | `checks_requested`, `destroyed` |
| `meta` | yes | `deleted` |
| `milestone` | yes | `closed`, `created`, `deleted`, `edited`, `opened` |
| `org_block` | yes | `blocked`, `unblocked` |
| `organization` | yes | `deleted`, `member_added`, `member_invited`, `member_removed`, `renamed` |
| `package` | yes | `published`, `updated` |
| `page_build` | yes | — |
| `personal_access_token_request` | yes | `approved`, `cancelled`, `created`, `denied` |
| `ping` | yes | — |
| `project` | yes | `closed`, `created`, `deleted`, `edited`, `reopened` |
| `project_card` | yes | `converted`, `created`, `deleted`, `edited`, `moved` |
| `project_column` | yes | `created`, `deleted`, `edited`, `moved` |
| `projects_v2` | yes | `closed`, `created`, `deleted`, `edited`, `reopened` |
| `projects_v2_item` | yes | `archived`, `converted`, `created`, `deleted`, `edited`, `reordered`, `restored` |
| `projects_v2_status_update` | yes | `created`, `deleted`, `edited` |
| `public` | yes | — |
| `pull_request` | yes | `assigned`, `auto_merge_disabled`, `auto_merge_enabled`, `closed`, `converted_to_draft`, `demilestoned`, `dequeued`, `edited`, `enqueued`, `labeled`, `locked`, `milestoned`, `opened`, `ready_for_review`, `reopened`, `review_request_removed`, `review_requested`, `synchronize`, `unassigned`, `unlabeled`, `unlocked` |
| `pull_request_review` | yes | `dismissed`, `edited`, `submitted` |
| `pull_request_review_comment` | yes | `created`, `deleted`, `edited` |
| `pull_request_review_thread` | yes | `resolved`, `unresolved` |
| `push` | yes | — |
| `registry_package` | yes | `published`, `updated` |
| `release` | yes | `created`, `deleted`, `edited`, `prereleased`, `published`, `released`, `unpublished` |
| `repository` | yes | `archived`, `created`, `deleted`, `edited`, `privatized`, `publicized`, `renamed`, `transferred`, `unarchived` |
| `repository_advisory` | yes | `published`, `reported` |
| `repository_dispatch` | yes | `sample.collected` |
| `repository_import` | yes | — |
| `repository_ruleset` | yes | `created`, `deleted`, `edited` |
| `repository_vulnerability_alert` | yes | `create`, `dismiss`, `reopen`, `resolve` |
| `secret_scanning_alert` | yes | `assigned`, `created`, `publicly_leaked`, `reopened`, `resolved`, `unassigned`, `validated` |
| `secret_scanning_alert_location` | yes | `created` |
| `secret_scanning_scan` | yes | `completed` |
| `security_advisory` | yes | `published`, `updated`, `withdrawn` |
| `security_and_analysis` | yes | — |
| `sponsorship` | yes | `cancelled`, `created`, `edited`, `pending_cancellation`, `pending_tier_change`, `tier_changed` |
| `star` | yes | `created`, `deleted` |
| `status` | yes | — |
| `sub_issues` | yes | `parent_issue_added`, `parent_issue_removed`, `sub_issue_added`, `sub_issue_removed` |
| `team` | yes | `added_to_repository`, `created`, `deleted`, `edited`, `removed_from_repository` |
| `team_add` | yes | — |
| `watch` | yes | `started` |
| `workflow_dispatch` | yes | — |
| `workflow_job` | yes | `completed`, `in_progress`, `queued`, `waiting` |
| `workflow_run` | yes | `completed`, `in_progress`, `requested` |
