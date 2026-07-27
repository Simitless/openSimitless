import { Meteor } from 'meteor/meteor';
import { LogError } from '/imports/admin/server/methodsErrorLog.js';
import { WebhooksLogsFunctions } from '/imports/admin/server/methodsWebhooksLogs.js';
import { Router } from '/imports/router/';

import { stripeHooks } from './stripe/hooks.js';
import { connectHooks } from './connect/hooks.js';

const Webhooks = {
	stripe: stripeHooks,
	connect: connectHooks,
}


const webhooks = Meteor.isProduction && HTTP.get('https://stripe.com/files/ips/ips_webhooks.json').data;

const acceptedIPs= (
	// priority to get address from stripe but code a historical fallback in case the request fails
	// defined from https://stripe.com/files/ips/ips_webhooks.json  / https://stripe.com/docs/ips
	Meteor.isProduction && (
		(webhooks && webhooks.WEBHOOKS && webhooks.WEBHOOKS.length && webhooks)
		|| { "WEBHOOKS":["54.187.174.169","54.187.205.235","54.187.216.72","54.241.31.99","54.241.31.102","54.241.34.107"], fallback: true}
	)
) || { "WEBHOOKS":["127.0.0.1"], development: true };

console.log("ACCEPTED STRIPE WEBHOOKS", acceptedIPs);

Router.server.route('/webhooks/stripe', async function (params, req, res, next) {
  console.log("stripe Webhook", req.headers["x-forwarded-for"], req.body.id, req.body.type, req.body.created);
	let event;
  try{
		// filter IPs for security
		const originIP = req.headers['x-forwarded-for'].split(', ')[0];
		if((_.isArray(originIP) && !~acceptedIPs["WEBHOOKS"].indexOf(originIP[0])) || !~acceptedIPs["WEBHOOKS"].indexOf(originIP)){
			throw new Meteor.Error("IP not allowed to call this webhook. " + originIP + '(' + req.headers['x-forwarded-for']+')');
		}

    event = await Webhooks.stripe.getEvent(req.body);
    if(event){
      const response = await Webhooks.stripe.processEvent(event);
      if(response){
        res.statusCode = 200;
        res.end(response);
        console.log("STRIPE WEBHOOK SUCCESS", response);
        return;
      }
    }
		// else{
    //   throw new Meteor.Error('No stripe event found', 'The stripe webhook failed to retrieve the submitted event.', req.body);
    // }

		res.statusCode = 200;
	  res.end('Stripe webhook done, but maybe not fully processed, default response 200');
		WebhooksLogsFunctions.logWebhookCall(req.body, null, {headers: req.headers, acceptedIPs, event});

  }catch(error){
    console.error("stripe Webhooks ERROR", error.error, error.reason);
		WebhooksLogsFunctions.logWebhookCall(req.body, error, {headers: req.headers, acceptedIPs});
    res.statusCode = 500;
    res.end('STRIPE WEBHOOK ERROR: '+error.message);
  }
});


Router.server.route('/webhooks/connect', async function (params, req, res, next) {
  // console.log("stripe connect Webhook", JSON.stringify(params), JSON.stringify(req.headers), JSON.stringify(req.body));
	console.log("stripe connect Webhook", req.headers["x-forwarded-for"], req.body.id, req.body.type, req.body.account, req.body.created);
	let event;
  try{
    // filter authorized IPs
		const originIP = req.headers['x-forwarded-for'].split(', ')[0];
    if((_.isArray(originIP) && !~acceptedIPs["WEBHOOKS"].indexOf(originIP[0])) || !~acceptedIPs["WEBHOOKS"].indexOf(originIP)){
      throw new Meteor.Error("IP not allowed to call this webhook. " + originIP + '(' + req.headers['x-forwarded-for']+')');
    }

    event = await Webhooks.connect.getEvent(req.body);
    if(event){
      const response = await Webhooks.connect.processEvent(event);
      if(response){
        res.statusCode = 200;
        res.end(response);
        console.log("STRIPE WEBHOOK CONNECT SUCCESS", response);
        return;
      }
    }
		// else{
    //   throw new Meteor.Error('No connect event found', 'The connect webhook failed to retrieve the submitted event.', req.body);
    // }
		res.statusCode = 200;
		res.end('Connect webhook done, but maybe not fully processed, default response 200');
		WebhooksLogsFunctions.logWebhookCall(req.body, null, {headers: req.headers, acceptedIPs, event});

  }catch(error){
    console.error("connect Webhooks ERROR", error.error, error.reason);
		WebhooksLogsFunctions.logWebhookCall(req.body, error, {headers: req.headers, acceptedIPs});
    res.statusCode = 500;
    res.end('CONNECT WEBHOOK ERROR: '+error.message);
  }
});
