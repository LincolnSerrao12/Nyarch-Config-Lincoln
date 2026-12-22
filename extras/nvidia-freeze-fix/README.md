# NVIDIA freeze fix

Applies [NVIDIA open-gpu-kernel-modules PR #1542](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1542) (patch by its original author, kept in `pr1542.patch`) to driver **620.85.02**.

```bash
./install.sh     # build and install, then reboot
./uninstall.sh   # back to the stock modules
```

Re-run `install.sh` after each kernel update. Once a newer driver includes the fix, this is no longer needed.
