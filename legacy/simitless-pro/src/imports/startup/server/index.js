import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';

import './settings.js';
import './issuesHandling.js';

import '../both/';

import '/imports/router/server/serverRoutes.js';

import '/imports/database/server/dbindex.js';
import '/imports/tools/timesync/server/';
import '/imports/tools/searchsource/server/';

import '/imports/data/calculation/server/calculationPublication.js';

import './dataQuality/historyCleanup.js';
import './dataQuality/quotaCheckWorkspaces.js';
import './systemFieldsBasics.js';

import './basicPublications.js';
import '/imports/tools/history/server/historyPublication.js';

import '/imports/security/accounts/server/';
import '/imports/security/server/browserPolicy.js';
import '/imports/security/server/quotasWaitingMethods.js';
import '/imports/security/server/quotasWaitingPublications.js';


import '/imports/data/export/server/csvExportMethod.js';

import '/imports/tools/uploadZone/server/signedUrl.js';
import '/imports/tools/maps/server/geocoder.js';
import '/imports/tools/uploadZone/lib/updateFileQuotasMethod.js';
import '/imports/tools/deployDate/server/deployDate.js';
import '/imports/tools/fieldLocker/server/fieldLockerMethods.js';
import '/imports/tools/fieldLocker/server/fieldLockerPublications.js';

import '/imports/security/denyUsersUpdateSecurity.js'; // set security on user database

import '/imports/tools/serverCode/server/';
import '/imports/tools/geoip/server/geoip.js';

import './tracking.js';
import './robots.js';
import './sitemap.js';

import '/imports/payments/server/';
import '/imports/emails/server/';
// import '/imports/tools/quotas/server/';

import './seoRouterTags.js';
import '/imports/routes.js';

import '/imports/startup/server/migration.js';

import './raven_sentry.js';
import '/imports/security/server/rateLimit.js';





// setup user accounts and guest system
