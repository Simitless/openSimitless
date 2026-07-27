import { Router } from '/imports/router/';

Router.buildroute({
	url: '/stripeoauth/',
  name: 'stripeoauth',
  template: 'stripeoauth',
  imports: {
  	client: async function(){
  		await import('/imports/sell/stripeOAuth/client/stripeoauth.js');
  	}
  }
});
