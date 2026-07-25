#! /bin/bash
set +e
echo "     =====     STARTING PRODUCTION DEPLOYMENT     =====     "
echo "     =====     Position bundle     =====     "
rm -f /var/www/simitless.com/prod_previous.tar.gz
mv /var/www/simitless.com/prod.tar.gz /var/www/simitless.com/prod_previous.tar.gz
cp /home/ffournier/build/prod.tar.gz /var/www/simitless.com/
cd /var/www/simitless.com/
# backup the new bundle for later in case it needs backtracking
cp prod.tar.gz prod_$(date -d "today" +"%Y-%m-%dT%H:%M").tar.gz
echo "     =====     Backup old bundle     =====     "
set -e
mv bundle/ old-bundle/
set +e
echo "     =====     Unpack bundle     =====     "
tar xvf prod.tar.gz
echo "     =====     Install packages     =====     "
cd bundle
sudo chmod 777 /var/www/simitless.com/bundle/programs/server/npm-shrinkwrap.json
(cd programs/server && npm install)
echo "     =====     Restarting pm2 container     =====     "
pm2 reload simitless --update-env
#pm2 reload /home/ff/ecosystem.config.js --update-env
pm2 save
echo "     =====     Clean up     =====     "
cd /var/www/simitless.com/
rm -rf old-bundle
rm /home/ffournier/build/prod.tar.gz
echo "     =====     DEPLOYMENT DONE     =====     "
set -e
