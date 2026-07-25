set -e
cd src
echo "     =====     STARTING STAGING BUILD     =====     "
echo "     =====     Creating bundle     =====     "
meteor npm run buildstage
echo "     =====     Uploading package    =====     "
scp ../build/stage/src.tar.gz ffournier@winterstorm.simitless.net:/home/ffournier/build/stage.tar.gz #this needs to be run manually the first time to add host to list of allowed fingerprints
echo "     =====     BUILD DONE     =====     "
echo "     =====     Launching deployment     =====     "
ssh ffournier@winterstorm.simitless.net "(cd /home/ffournier/scripts && sudo ./build-staging.sh)" &  # this script needs to be added into the sudoers on the server "username ALL=(ALL) NOPASSWD: /path/to/script" https://askubuntu.com/a/425762
