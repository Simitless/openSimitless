
#! /bin/bash
echo "     =====     Position bundle     =====     "
mv /var/www/meteor/simitless.com/stage_previous.tar.gz /home/ffournier/build/stage.tar.gz
echo "     =====     Redeploy     =====     "
cd /home/ffournier/scripts
sudo ./build-staging.sh
echo "     =====     RESTORE DONE     =====     "
