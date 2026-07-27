import { Meteor } from 'meteor/meteor';

import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Workflows, WorkflowSteps, WorkflowRun } from '/imports/database/collections/workflows.js';
import { Types } from '/imports/database/collections/types.js';
import { Prospects } from '/imports/database/collections/prospects.js';
import { UsersActions } from '/imports/database/collections/usersActions.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Notifications } from '/imports/database/collections/notifications.js';
import { HistorySessions, UsersHistory } from '/imports/database/collections/usershistory.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { Invoices } from '/imports/database/collections/invoices.js';
import { Invitations } from '/imports/database/collections/invitations.js';
import { EmailSent } from '/imports/database/collections/emailsent.js';
import { SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { Applications } from '/imports/database/collections/applications.js';
import { ErrorLogs } from '/imports/database/collections/errorlogs.js';
import { WebhooksLogs } from '/imports/database/collections/webhookslogs.js';
import { EditLocks } from '/imports/database/collections/editlocks.js';
import { GlobalValues } from '/imports/database/collections/globalValues.js';
import { CalculationHistory } from '/imports/database/collections/calcHistory.js';

// MongoUtils.clearDBIndexes();

Meteor.startup(function(){
  console.log("ENSURE DB INDEXES");

  Types.createIndex({order: 1});
  Types.createIndex({_id:1, order: 1});
  Types.createIndex({_id:1, as: 1});
  Types.createIndex({appId: 1});
  Types.createIndex({appId:1, prts: 1});
  Types.createIndex({appId:1, sub: 1});
  Types.createIndex({orgId: 1});
  Types.createIndex({orgId:1 ,as: 1});
  Types.createIndex({prts: 1});
  Types.createIndex({sub: 1});
  Types.createIndex({linked: 1});
  Types.createIndex({link: 1});
  Types.createIndex({appId:1, modelOn: 1});
  Types.createIndex({calc: 1});
  Types.createIndex({initcalc: 1});
  Types.createIndex({manualcalc: 1});
  Types.createIndex({calc: 1, "formula.typeId": 1});
  Types.createIndex({"formula.typeId": 1});
  Types.createIndex({displ: 1, displc: 1});
  Types.createIndex({direct: 1});
  Types.createIndex({on: 1});
  Types.createIndex({mod: -1});
  Types.createIndex({override: 1});
  Types.createIndex({by: 1});
  Types.createIndex({modby: 1});
  Types.createIndex({"$**": "text"});     // model: 1, prts: 1,

  Workspaces.createIndex({urlid: 1}, {unique: 1});
  Workspaces.createIndex({pastid: 1}, {unique: true, sparse: true});
  Workspaces.createIndex({referrer: 1}, {unique: true, sparse: true});
  Workspaces.createIndex({domains: 1}, {unique: true, sparse: true});
  Workspaces.createIndex({_id: 1, urlid: 1, pastid: 1, domains: 1});
  Workspaces.createIndex({"stripe.id": 1});
  Workspaces.createIndex({"oldStripe.id": 1});
  Workspaces.createIndex({sessions: 1});
  Workspaces.createIndex({waiting: 1});
  Workspaces.createIndex({sessions: 1, waiting: 1});
  Workspaces.createIndex({appIds: 1});
  Workspaces.createIndex({billUsr: 1});
  Workspaces.createIndex({on: 1});
  Workspaces.createIndex({mod: -1});
  Workspaces.createIndex({by: 1});
  Workspaces.createIndex({modby: 1});
  Workspaces.createIndex({"$**": "text"});

  Applications.createIndex({urlid: 1}, {unique: 1});
  Applications.createIndex({pastid: 1}, {unique: true, sparse: true});
  Applications.createIndex({domains: 1}, {unique: true, sparse: true});
  Applications.createIndex({_id: 1, urlid: 1, pastid: 1, domains: 1});
  Applications.createIndex({_id: 1, urlid: 1, pastid: 1, domains: 1, open: 1});
  Applications.createIndex({sessions: 1});
  Applications.createIndex({waiting: 1});
  Applications.createIndex({sessions: 1, waiting: 1});
  Applications.createIndex({model: 1});
  Applications.createIndex({orgId: 1});
  Applications.createIndex({open: 1});
  Applications.createIndex({on: 1});
  Applications.createIndex({mod: -1});
  Applications.createIndex({by: 1});
  Applications.createIndex({modby: 1});
  Applications.createIndex({"$**": "text"}); // model: 1,

  Dashboards.createIndex({orgId: 1});
  Dashboards.createIndex({appId: 1});
  Dashboards.createIndex({on: 1});
  Dashboards.createIndex({mod: -1});

  Graphs.createIndex({orgId: 1});
  Graphs.createIndex({appId: 1});
  Graphs.createIndex({typeId: 1});
  Graphs.createIndex({on: 1});
  Graphs.createIndex({mod: -1});

  GraphSeries.createIndex({orgId: 1});
  GraphSeries.createIndex({appId: 1});
  GraphSeries.createIndex({graphId: 1});

  Notifications.createIndex({to: 1});
  Notifications.createIndex({unread: 1});
  Notifications.createIndex({to: 1,tooOften: 1});
  Notifications.createIndex({to: 1, unread: 1});
  Notifications.createIndex({from: 1});
  Notifications.createIndex({from: 1, unread: 1});

  Workflows.createIndex({orgId: 1});
  Workflows.createIndex({appId: 1});
  Workflows.createIndex({active: 1});
  Workflows.createIndex({appId: 1, active: 1});
  Workflows.createIndex({on: 1});
  Workflows.createIndex({mod: -1});

  WorkflowSteps.createIndex({wfId: 1});
  WorkflowSteps.createIndex({next: 1});

  WorkflowRun.createIndex({wfId: 1});

  Landings.createIndex({orgId: 1});
  Landings.createIndex({appId: 1});

  LandingsPublished.createIndex({orgId: 1});
  LandingsPublished.createIndex({appId: 1});
  LandingsPublished.createIndex({urlid: 1});

  Products.createIndex({orgId: 1});
  Products.createIndex({appId: 1});
  Products.createIndex({avail: 1});
  Products.createIndex({appId: 1, avail: 1});
  Products.createIndex({"$**": "text"});

  ProductSub.createIndex({"stripe.id": 1});
  ProductSub.createIndex({userId: 1});
  ProductSub.createIndex({billUsr: 1});
  ProductSub.createIndex({newbillUsr: 1});
  ProductSub.createIndex({"stripe.id": 1});
  ProductSub.createIndex({userId:1, billUsr:1, newbillUsr: 1});
  ProductSub.createIndex({priceId: 1});
  ProductSub.createIndex({cancel: 1});
  ProductSub.createIndex({"stripe.subscriptions.data.0.status": 1});
  ProductSub.createIndex({prodId: 1});
  ProductSub.createIndex({end: 1});

  Invoices.createIndex({id: 1});
  Invoices.createIndex({"charges.id": 1});
  Invoices.createIndex({customer: 1});
  Invoices.createIndex({"$**": "text"});

  Prospects.createIndex({appId: 1});
  Prospects.createIndex({orgId: 1});
  Prospects.createIndex({"$**": "text"});

  UsersActions.createIndex({userId: 1});
  UsersActions.createIndex({lang: 1});
  UsersActions.createIndex({on: 1});
  UsersActions.createIndex({time: 1});
  UsersActions.createIndex({resCount: 1});
  UsersActions.createIndex({limit: 1});
  UsersActions.createIndex({skip: 1});
  UsersActions.createIndex({"$**": "text"});

  Invitations.createIndex({orgId: 1});
  Invitations.createIndex({appId: 1});
  Invitations.createIndex({to: 1});
  Invitations.createIndex({email: 1, key: 1});
  Invitations.createIndex({email: 1});
  Invitations.createIndex({key: 1});
  Invitations.createIndex({email: 1, orgId: 1});
  Invitations.createIndex({email: 1, appId: 1});

  EmailSent.createIndex({to: 1});
  EmailSent.createIndex({template: 1});
  EmailSent.createIndex({to: 1, template: 1});
  EmailSent.createIndex({"$**": "text"});

  SavedPerspectives.createIndex({by: 1});
  SavedPerspectives.createIndex({typeId: 1, by: 1, default: 1, public: 1});
  SavedPerspectives.createIndex({typeId: 1, default: 1, public: 1});
  SavedPerspectives.createIndex({default: 1});
  SavedPerspectives.createIndex({public: 1});
  SavedPerspectives.createIndex({typeId: 1});
  SavedPerspectives.createIndex({typeId: 1, by: 1});
  SavedPerspectives.createIndex({typeId: 1, public: 1});

  TransformModels.createIndex({by: 1});
  TransformModels.createIndex({printable: 1});
  TransformModels.createIndex({pdfable: 1});
  TransformModels.createIndex({basicable: 1});
  TransformModels.createIndex({rich: 1});
  TransformModels.createIndex({typeId: 1});
  TransformModels.createIndex({typeId: 1, by: 1});

  ErrorLogs.createIndex({on: 1});
  ErrorLogs.createIndex({"$**": "text"});

  WebhooksLogs.createIndex({id: 1});
  WebhooksLogs.createIndex({"$**": "text"});

  HistorySessions.createIndex({startTime: 1});
  HistorySessions.createIndex({logOutTime: 1});
  HistorySessions.createIndex({id: 1}); // faster HistorySessions.upsert
  HistorySessions.createIndex({on: 1});
  HistorySessions.createIndex({"$**": "text"});

  UsersHistory.createIndex({on: 1});
  UsersHistory.createIndex({"$**": "text"});

  EditLocks.createIndex({inputId: 1});
  EditLocks.createIndex({userId: 1});
  EditLocks.createIndex({connectionId: 1});

  GlobalValues.createIndex({key: 1});

  CalculationHistory.createIndex({typeId: 1});
  CalculationHistory.createIndex({retain: 1, typeId: 1});

  Meteor.users.createIndex({emails: 1});
  // Meteor.users.createIndex({'emails.address': 1}); // exists
  Meteor.users.createIndex({'emails.verified': 1});
  Meteor.users.createIndex({'emails.address': 1, 'emails.verified': 1});
  Meteor.users.createIndex({'profile.name': 1});
  Meteor.users.createIndex({'status.online': 1});
  Meteor.users.createIndex({'status.lastLogin.date': 1});
  // Meteor.users.createIndex({'services.resume.loginTokens.hashedToken': 1}, {sparse: true}); // exists
  // Meteor.users.createIndex({username: 1});  // exists
  Meteor.users.createIndex({username: 1, createdAt: 1});
  Meteor.users.createIndex({createdAt: 1});
  // Meteor.users.createIndex({roles: 1}); // key too large to index
  Meteor.users.createIndex({apiKey: 1});
  Meteor.users.createIndex({emailKey: 1});

  console.log("DB INDEXES DONE");
});
