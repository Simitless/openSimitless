import { Meteor } from 'meteor/meteor';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { VATrates } from '/imports/tools/VATRates.js';
import throwError from '/imports/tools/throwError.js';
import stripe from '/imports/payments/server/stripe.js';
import {check, Match} from '/imports/security/extendCheck.js';
import { SimLog } from '/imports/tools/simlog.js';

export async function ensureStripeWs(ws){
  if(ws.stripe){
    return ws;
  }else{
    await createStripeCustomer(ws._id);
    return Workspaces.findOne({_id: ws._id});
  }
}

export async function getWsUserCheck(wsId,  // const {ws, user} = getWsUserCheck(wsId);
  {
    ignoreBillingNoUser = false,  //const {ws} = getWsUserCheck(wsId, {ignoreBillingNoUser: true});
    dontCreateStripe = false  //const {ws} = getWsUserCheck(wsId, {dontCreateStripe: true});
  } = {}){
  check(wsId, Match.DocumentId);
  if(!wsId){
    throwError(5084);
  }else{
    const ws = (dontCreateStripe && Workspaces.findOne({_id: wsId})) || await ensureStripeWs(Workspaces.findOne({_id: wsId}));
    if(!ws){
      throwError(5081);
    }else{
      //check current user is billing responsible
      if(ignoreBillingNoUser){
        return {ws};
      }else{
        const user = Meteor.users.findOne({_id: ws.billUsr}); //emails: {$exists: true}
        if(!user){
          throwError(5082);
        }else{
          if(!(user._id == Meteor.userId() || SystemRoles.isInSystemRole(user, 'simitless-impersonate'))){
            throwError(5100);
          }else{
            return {ws, user};
          }
        }
      }
    }
  }
}

export async function createStripeCustomer(wsId){
  SimLog.path({wsId});

  const {ws, user} = await getWsUserCheck(wsId, {dontCreateStripe: true}); // don't create stripe, this is done here...

  //create customer
  try{
    const email = user && user.emails && user.emails[0] && user.emails[0].address;

    const newStripeCustomerSettings = {
      description: ((ws.name && (ws.name+" ")) || "") + "<" + email + ">" ,
      email,
      // invoice_prefix: "FOF19",
      metadata: {
        orgId: ws._id,
        billUsr: ws.billUsr,
      },
      tax_exempt: VATrates.getVATthresholdNotMet(ws.residence && ws.residence.inferred)? 'exempt':'none',
    };

    if(ws.address){
        newStripeCustomerSettings.address = _.omit(ws.address, 'name', 'countryCode');
        newStripeCustomerSettings.name = ws.address.name;
        if(user.profile && user.profile.lang) newStripeCustomerSettings.preferred_locales = [user.profile.lang];
    }else{
      newStripeCustomerSettings.name = user.profile.name;
      if(user.profile && user.profile.lang) newStripeCustomerSettings.preferred_locales = [user.profile.lang];
    }

    const customer = await stripe.customers.create(newStripeCustomerSettings);

    const updateWorkspace = { $set: { stripe: customer } };
    if(ws.billing.currency != (ws.newBilling && ws.newBilling.currency)){
      updateWorkspace["$set"]["billing.currency"] = ws.newBilling && ws.newBilling.currency || ws.billing && ws.billing.currency
    }
    Workspaces.update({_id: ws._id}, updateWorkspace);
  }catch(error){
    throwError(5070, {message: error.message, details: "createStripeCustomer"});
  }

  return true;
};

export async function updateLocalCustomerRecord(wsId){
  SimLog.path({wsId});
  check(wsId, Match.DocumentId);
  const {ws} = await getWsUserCheck(wsId, {ignoreBillingNoUser: true, dontCreateStripe: true});

  if(ws && ws.stripe && ws.stripe.id){
    try{
      Workspaces.update({_id: ws._id}, {$set: {stripe: await stripe.customers.retrieve(ws.stripe.id)}});
    }catch(error){
      throwError(5070, {message: error.message, details: "updateLocalCustomerRecord"});
    }

    return true;
  }else{
    throwError(5083, {ws_name: ws.name, ws_id: ws._id});
  }
};
