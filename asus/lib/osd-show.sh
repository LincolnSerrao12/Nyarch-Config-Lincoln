#!/usr/bin/env bash
# osd-show.sh <icon-name> <text>: GNOME's own on-screen pill via the kbd-lighting-osd@lincoln extension.
gdbus call --session --dest org.gnome.Shell --object-path /org/lincoln/KbdOsd \
    --method org.lincoln.KbdOsd.Show "$1" "$2" >/dev/null 2>&1
