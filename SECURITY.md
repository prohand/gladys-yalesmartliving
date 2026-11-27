# Security policy

This integration drives a **burglar alarm and door locks**: a flaw in it can
open a door or disarm a house. Please report anything suspicious, even when
you are not sure it is exploitable.

## Supported versions

Only the latest release of the Yale Smart Living integration receives security
fixes. Update the integration from the Gladys store before reporting an issue.

| Version      | Supported |
| ------------ | --------- |
| 1.x (latest) | Yes       |
| older        | No        |

## Reporting a vulnerability

Please do **not** open a public issue, pull request or forum post for a
security problem.

Report it privately through GitHub: open the **Security** tab of
[prohand/gladys-yalesmartliving](https://github.com/prohand/gladys-yalesmartliving/security),
then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- any log line that helps (remove e-mails, passwords, PIN codes, tokens and
  addresses first).

You should get a first answer within 7 days. A fix is released as a new version
of the integration, and the advisory is published once users can update.

## Scope

In scope: the code of this repository and the Docker image it publishes —
including how it stores and sends the Yale password, the lock PIN code and the
cloud tokens, and who can arm, disarm, lock or unlock through it (devices,
scenes, dashboard widget).

Out of scope: Gladys Assistant itself (report to
[GladysAssistant/Gladys](https://github.com/GladysAssistant/Gladys/security)),
the Yale cloud, the Yale app and the Yale hardware (report to Yale / ASSA ABLOY).

## What the integration does to stay safe

- The password and the PIN code are `secret` fields: Gladys stores them as
  secrets, and the integration never writes them, nor the tokens, to a log line
  or an error message.
- It only talks to the Yale cloud, over HTTPS; a host announced by the cloud is
  only followed when it is HTTPS.
- Unlocking needs a PIN code typed by the owner in the configuration: without
  it, Gladys can lock the doors but never unlock them.
- The arm / disarm buttons of the dashboard widget are off by default, and ask
  for a confirmation when turned on.
- After a refused password, it waits five minutes before trying again, so the
  Yale account is not locked by repeated attempts.
- The container runs as a non-root user on a read-only file system.

## Good practices for users

- Invite a dedicated user for Gladys in the Yale app, instead of typing your
  own password, and remove it from the app if Gladys is ever compromised.
- Keep the widget buttons off on any dashboard shown to visitors or on a wall.
- Keep Gladys and the integration up to date.
