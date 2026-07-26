import { Meteor } from 'meteor/meteor';
import stripePackage from 'stripe';

export default stripe = stripePackage(Meteor.settings.Stripe.secretKey);
