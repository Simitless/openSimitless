#! /bin/bash
set +e
echo "     =====     STARTING STAGING DEPLOYMENT     =====     "
echo "     =====     Position bundle     =====     "
rm -f /var/www/staging.simitless.net/stage_previous.tar.gz
mv /var/www/staging.simitless.net/stage.tar.gz /var/www/staging.simitless.net/stage_previous.tar.gz
cp /home/ffournier/build/stage.tar.gz /var/www/staging.simitless.net/
cd /var/www/staging.simitless.net/
# backup the new bundle for later in case it needs backtracking
cp stage.tar.gz stage_$(date -d "today" +"%Y-%m-%dT%H:%M").tar.gz
echo "     =====     Backup old bundle     =====     "
set -e
mv bundle/ old-bundle/
set +e
echo "     =====     Unpack bundle     =====     "
tar xvf stage.tar.gz
echo "     =====     Install packages     =====     "
cd bundle
sudo chmod 777 /var/www/staging.simitless.net/bundle/programs/server/npm-shrinkwrap.json
(cd programs/server && sudo npm install)
echo "     =====     Restarting pm2 container     =====     "
pm2 reload simStage --update-env
#sudo -u deploy pm2 reload /home/ff/ecosystem.config.js --update-env
pm2 save
echo "     =====     Clean up     =====     "
cd /var/www/staging.simitless.net/
rm -rf old-bundle
rm /home/ffournier/build/stage.tar.gz
echo "     =====     DEPLOYMENT DONE     =====     "
set -e
