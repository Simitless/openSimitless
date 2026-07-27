import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';

async function titleFromProduct(){
	const urlid = Router.getParam('appUrlId');
	const prodId = Router.getParam('productId');
	if(urlid && prodId){
		const { Applications } = await import('/imports/database/collections/applications.js');
		const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
		const { Products } = await import('/imports/database/collections/products.js');
		const prod = Products.findOne({ _id: prodId }, {fields: {i18n: 1}});
		if(app && prod){
			const appName = Locale.field(app, 'name', app);
			const prodName = Locale.field(prod, 'name', app);
			if(appName && prodName) return Locale.translate(Router.getComputeRouteNameKey(), {app_name: appName, product_name: prodName});
		}
	}
}

Router.buildroute({
	url: '/a/:appUrlId/product/:productId',
  name: 'productId',
  template: 'productLoader',
  title: titleFromProduct,
	imports: {
		client: async function(){
			await import('/imports/sell/product/client/product.js');
		},
		server: async function(){
			await import('/imports/sell/product/server/productPublications.js');
		}
	}
});

Router.buildroute({url: '/a/:appUrlId/products' , redir: '/a/:appUrlId/product' });
Router.buildroute({
	url: '/a/:appUrlId/product',
  name: 'productlist',
  template: 'productListLoader',
  title: Router.helpers.titleFromApp,
	imports: {
		client: async function(){
			await import('/imports/sell/product/client/productList.js');
		},
		server: async function(){
			await import('/imports/sell/product/server/productPublications.js');
		}
	}
});

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/sell/product/methodsProducts.js'),
			import('/imports/sell/product/productImageSlingshot.js'),

			import('/imports/sell/product/client/productEditor.js')
		]);
	},
	server: async function(){
		await Promise.all([
			import('/imports/sell/product/methodsProducts.js'),
			import('/imports/sell/product/productImageSlingshot.js'),

			import('/imports/sell/product/server/productPublications.js')
		]);
	}
}

Router.buildroute({
	url: '/a/:appUrlId/product/:productId/edit',
  name: 'productIdEdit',
  template: 'productEditorLoader',
  title: titleFromProduct,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/product/:productId/edit/pricing',
  name: 'productIdEditPrice',
  template: 'productEditorLoader',
  title: titleFromProduct,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/product/:productId/edit/settings',
  name: 'productIdEditContent',
  template: 'productEditorLoader',
  title: titleFromProduct,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/product/:productId/edit/subscribers',
  name: 'productIdEditUsers',
  template: 'productEditorLoader',
  title: titleFromProduct,
	imports
});
