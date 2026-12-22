#!/usr/bin/env python3
# Shows a pill when the power mode changes (Fn+F5, quick settings, ROG Control Center, gamemode...).
# Fn+F5 is handled by the kernel (asus-wmi cycles /sys/firmware/acpi/platform_profile) and sends no key,
# so this watches the file instead. Runs as the user service profile-osd.service.
import os, select, subprocess, time
PATH = "/sys/firmware/acpi/platform_profile"
OSD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "osd-show.sh")
NAMES = {"quiet": ("power-profile-power-saver-symbolic", "Silent"),
         "low-power": ("power-profile-power-saver-symbolic", "Silent"),
         "balanced": ("power-profile-balanced-symbolic", "Balanced"),
         "performance": ("power-profile-performance-symbolic", "Performance")}

def read():
    with open(PATH) as f:
        return f.read().strip()

last = read()
while True:
    # sysfs wakes poll() with POLLPRI on change; the 2 s timeout is a fallback.
    with open(PATH) as f:
        f.read()
        p = select.poll(); p.register(f, select.POLLPRI | select.POLLERR)
        p.poll(2000)
    time.sleep(0.15)          # let a burst of presses settle; show only the final mode
    cur = read()
    if cur != last:
        last = cur
        icon, name = NAMES.get(cur, ("power-profile-balanced-symbolic", cur.title()))
        subprocess.run([OSD, icon, name])
