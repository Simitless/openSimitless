set -e
cd src
echo "     =====     STARTING PRODUCTION BUILD     =====     "
echo "     =====     Creating bundle     =====     "
meteor npm run buildprod
echo "     =====     Uploading package    =====     "
scp ../build/prod/src.tar.gz ffournier@ws1.mayetco.fr:/home/ff/build/prod.tar.gz #this needs to be run manually the first time to add host to list of allowed fingerprints
echo "     =====     BUILD DONE     =====     "
echo "     =====     Launching deployment     =====     "
ssh ffournier@ws1.mayetco.fr "cd /home/ffournier/scripts && sudo ./build-prod.sh"   # this script needs to be added into the sudoers on the server "username ALL=(ALL) NOPASSWD: /path/to/script" https://askubuntu.com/a/425762
echo "     =====     Launch deployment manually     =====     "
