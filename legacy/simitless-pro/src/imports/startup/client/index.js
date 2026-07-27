import '/imports/tools/client/logpreventer.js';

import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';

import './raven_sentry.js';

import './extendMeteorTools.js';

import '../both/';

import '/imports/style/global/index.scss';

import 'bootstrap';

// import './registerWorker.js';

import './fontawesome/';

import '/imports/tools/client/installable/';

import '/imports/tools/client/blazeHelpers/helpers.js';
import '/imports/tools/client/blazeHelpers/format.js';
import '/imports/tools/client/blazeHelpers/logics.js';

import './isMobile.js';

import '/imports/tools/deployDate/client/deployDate.js';

import './preventClosing.js';

import './resetMarkDel.js';
import './languageRecord.js';
import './body.js';
import './globalEvents.js';
import './sessionReplay.js';
// import './matomo.js'; // import './ga.js'; // IMPORTED IN MAIN HEAD FILE
import './stopEvent.js';
import './hotkeys.js';

import '/imports/components/client/tooltip.js';


import '/imports/security/accounts/client/';

import './subscriptionProgressBar.js'
import './seo.js';
import './serviceWorker.js';
import './tracking.js';
import './processError.js';

import '/imports/routes.js';

// user accounts and guest setup
