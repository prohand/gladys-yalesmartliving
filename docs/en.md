# Yale Smart Living

This integration connects Gladys to a **Yale Smart Living** alarm (Sync Smart
Home Alarm, Smart Home Alarm hubs managed with the _Yale Smart Living_ app):
arm or disarm it, follow its door contacts, and lock or unlock the Yale smart
locks paired to the hub.

Requires **Gladys 5.3 or later**.

## What you need

- The alarm hub, installed and online: the integration reads it through the
  Yale cloud, exactly like the app does. There is no local connection.
- The e-mail and password of a Yale Smart Living account.
- To unlock a smart lock from Gladys: a PIN code of that lock.

> **Tip:** in the Yale app, invite a second user just for Gladys. Your own
> password then never needs to be typed into Gladys, and you can remove that
> access at any time from the app.

## Setup

1. Install the integration from the Gladys store.
2. In its **Configuration** tab, fill in:
   - **Yale account e-mail** and **Yale account password**;
   - **Alarm area**: leave `1` unless your hub has several areas;
   - **Lock PIN code**: only if you want to _unlock_ doors from Gladys;
   - **Refresh interval**: how often the cloud is read, 60 s by default.
3. Click **Test the connection**: the answer gives the current alarm mode and
   how many devices were found.
4. Open the **Discovery** tab and add the devices you want.

## The devices

| Device in Gladys | Features                                                   |
| ---------------- | ---------------------------------------------------------- |
| Yale alarm       | Alarm mode (drop-down), hub battery low, tamper            |
| Door contact     | Opening sensor (open / closed)                             |
| Smart lock       | Lock (locked / unlocked, controllable), door (open/closed) |
| Temperature      | Temperature (°C), for the accessories that report one      |

Motion detectors, keypads, sirens and key fobs are not published: the cloud
reports no usable state for them while the alarm is disarmed.

### The alarm mode

The **Alarm mode** feature has three values:

| Value    | Meaning                     |
| -------- | --------------------------- |
| `disarm` | Disarmed                    |
| `home`   | Armed home (partial, night) |
| `arm`    | Armed away (full)           |

Change it from the device, a scene or the widget. Gladys shows the new mode at
once and reads the cloud again ten seconds later to confirm it.

### Smart locks

- **Locking** needs nothing more: the door must be closed.
- **Unlocking** needs the **Lock PIN code** of the configuration. Without it,
  Gladys refuses to unlock and never asks the cloud.
- When the door is open, the lock cannot tell its bolt: only the **Door**
  feature is updated.

## Scenes (Gladys 5.1+)

### Triggers

| Trigger                           | Filters                   | Variables                         |
| --------------------------------- | ------------------------- | --------------------------------- |
| The Yale alarm mode changes       | new mode, changed from    | `mode`, `previous_mode`, `origin` |
| A Yale door opens or closes       | door, state               | `device_name`, `state`            |
| A Yale lock is locked or unlocked | lock, state, changed from | `device_name`, `state`, `origin`  |
| The Yale hub reports a fault      | fault                     | `fault`                           |

The **changed from** filter tells an order given by Gladys (`gladys`) from
anything else (`yale`: the app, a keypad, a key fob, a key). A scene that gives
an order in answer to a change should filter on `yale`: it can then never
trigger itself.

A change is seen at the next cloud read, so up to one refresh interval later.

### Actions

| Action                  | Outputs                                |
| ----------------------- | -------------------------------------- |
| Set the Yale alarm mode | `done`, `mode`                         |
| Lock a Yale lock        | `done`                                 |
| Unlock a Yale lock      | `done`                                 |
| Read the Yale alarm now | `mode`, `open_doors`, `unlocked_locks` |

An action that the hub refuses does not stop the scene: its `done` output is
`false`. Use a condition on it if the rest of the scene depends on it.

Example: _when the last person leaves, arm the alarm, unless a door is open_:
add **Read the Yale alarm now**, a condition `open_doors` equals `0`, then
**Set the Yale alarm mode** to _Arm away_.

## Dashboard widget

The **Yale alarm** widget shows the alarm mode, the cloud connection, the hub
health and up to seven doors and locks.

It can also show **Arm away**, **Arm home** and **Disarm** buttons. They are
**off by default**: anyone who can see the dashboard could disarm the alarm.
Turn them on in the widget settings only for a dashboard you trust. Each button
asks for a confirmation.

## Troubleshooting

| Message or symptom                        | What to do                                                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Yale refused the e-mail or the password" | Check them by signing in to the Yale Smart Living app. After a refusal, Gladys waits 5 minutes before trying again, so the account is not locked. |
| "The Yale cloud cannot be reached"        | The hub or the Yale cloud is offline. Gladys keeps trying at each refresh interval.                                                               |
| No alarm mode                             | Check the **Alarm area** number.                                                                                                                  |
| A device is missing                       | Only door contacts, locks and temperature sensors are published. Click **Test the connection** to see what the hub lists.                         |
| Unlocking fails                           | Fill in the **Lock PIN code**, and check it on the lock.                                                                                          |

## Privacy and security

- The password and the PIN code are stored by Gladys as secrets. They are never
  written to the logs.
- The integration only talks to the Yale cloud (`mob.yalehomesystem.co.uk`),
  over HTTPS.
- This integration is not made nor endorsed by Yale or ASSA ABLOY. It uses the
  same cloud service as the Yale Smart Living app.
