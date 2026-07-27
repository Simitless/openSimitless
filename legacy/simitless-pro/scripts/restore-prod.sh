
#! /bin/bash
echo "     =====     Position bundle     =====     "
mv /var/www/meteor/simitless.com/prod_previous.tar.gz /home/ffournier/build/prod.tar.gz
echo "     =====     Redeploy     =====     "
cd /home/ffournier/scripts
sudo ./build-prod.sh
echo "     =====     RESTORE DONE     =====     "
