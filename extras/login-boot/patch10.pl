s/\techo\t'\$\(echo "\$message" \| grub_quote\)'\n\tlinux\t/\tinsmod png\n\tbackground_image \/grub\/nyarch-loading.png\n\tlinux\t/;
s/\techo\t'\$\(echo "\$message" \| grub_quote\)'\n//g;
s/(\tbackground_image \/grub\/nyarch-loading.png\n)(?!\techo)/$1\techo\n/;
