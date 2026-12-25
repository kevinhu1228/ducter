---
title: The Windows app
description: Try Ducter's own window on a Windows PC, an experimental preview that shows a Ducter running on your Mac or a Linux server.
order: 3.3
---

# The Windows app (experimental)

This is Ducter's own app on Windows: your conversation, your tasks and what needs you, in a window
of its own. It shows a Ducter that runs somewhere else, on your Mac or a Linux server. It doesn't
run Ducter on the PC.

It is an **experimental preview**. It isn't signed yet, it doesn't update itself, and it has been
tried on few computers. If you'd rather wait, your Ducter in a browser does the same work.

## Before you start

- **Windows 10 or 11, 64-bit.** We have tried it on Windows 11.
- **A Ducter already running** on a Mac or a Linux server ([Install](install.md)).
- **An address the PC can reach it at.** It's the same address your phone would use:
  [Your phone](phone.md#connect-your-phone) says how to get one.

## Open it

1. From the [latest release](https://github.com/wey-gu/ducter/releases/latest), download
   `ducter-app-<version>-windows-x64.zip`. A release without that file doesn't have the Windows app.
2. To check the download, compare its SHA-256 with its line in the release's `SHA256SUMS.txt`:

   ```powershell
   Get-FileHash .\ducter-app-*-windows-x64.zip
   ```

3. Unzip it and open **DucterApp.exe**. There is no installer: put the file wherever you like.
4. Windows shows **Windows protected your PC**, because the app isn't signed. If the checksum
   matched, choose **More info**, then **Run anyway**. On a PC your company manages, this may be
   blocked.
5. On the computer running Ducter, run `ducter pair`. Type the address and the code it shows, and
   choose **Connect**. The PC remembers it from then on.

## What's different from the Mac app

- **The keys** are Windows' own: **Ctrl** where the Mac has ⌘. **Ctrl+/** lists them all. **Alt**
  or **F10** opens the menus.
- **Closing the window** keeps Ducter beside the clock, so it can tell you when something needs
  you. Click its icon there and choose **Quit** to close it fully. Turn off **Settings › Look and
  sound › Show beside the clock**, and closing the window quits.
- **Opening it again** while it's open brings the same window back.

To move to a newer version, quit the app and put the new `DucterApp.exe` in place of the old one.
Your connection and settings stay.

## What isn't there yet

- Running Ducter itself on Windows.
- Updating itself, an installer, and a signed app.
- Talking by voice, and reading messages aloud.
- iMessage and tasks in your apps, which need a Mac.

To let tasks run *on* the PC, add it as a computer: [A Windows PC](windows-worker.md). The two are
separate, and one PC can have both.

## Remove it

Quit the app and delete `DucterApp.exe`. What it kept is in two folders, `%APPDATA%\Ducter` and
`%LOCALAPPDATA%\Ducter`: delete them too. On the computer running Ducter, `ducter devices`
disconnects the PC.

## Tell us how it goes

[Report a problem](https://github.com/wey-gu/ducter/issues/270) with your Windows version, your
screen's scale (**Settings › System › Display**), and what you saw. The app's log is
`%LOCALAPPDATA%\Ducter\app.log`. It has the address of your Ducter in it, so read it before you
share it.
