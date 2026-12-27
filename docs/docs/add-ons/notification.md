# Notifications (part of Policies)

**Notifications** tell people what happens to their work. It is a part of the [Policies](policies.md) add-on (an
add-on of its own before 3.8), with no switch of its own: it is on while Policies is on, which is turned on or off on
**Dashboard ▸ Settings ▸ Policies** ([the Settings page](../integration-settings.md); `/dashboard/settings/notification`
leads there). In `app-config.json`, `notification` means `policies`.

## What it does

- [Notification policies](../notification-policies.md) (`owf:notificationPolicy`): decision tables whose rules say
  whom to tell, and with what message, as tasks start and end and as a case ends.
- Each notification is kept (**Dashboard ▸ Notifications**; an administrator's, every one, under **Dashboard ▸ Administration**), and delivered by the application's `notify` (its
  delegate). Without one, or with `NOTIFICATIONS=record`, it is kept and not sent: OWF does not email for a policy.
  The Settings page's Policies area says which.

## Its settings

| Setting | |
|---|---|
| `NOTIFICATIONS` | How notifications are delivered, or only kept (`record`) |

## When Policies is off

A model keeps its notification policy; the engine ignores it, and the model's checks say so (`add-on-off`). The
Notifications page is not there.
