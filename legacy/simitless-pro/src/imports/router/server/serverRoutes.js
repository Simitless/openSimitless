import { Router } from '/imports/router/';

//legacy routes
// Router.server.route('/de', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/de/:refer', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/en', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/en/:refer', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/es', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/es/:refer', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/fr', function(params, req, res, next) { res.writeHead(302, {'Location': 'https://simitless.fr'}); res.end(); });
// Router.server.route('/fr/:refer', function(params, req, res, next) { res.writeHead(302, {'Location': 'https://simitless.fr'}); res.end(); });
// Router.server.route('/it', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/it/:refer', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/pt', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });
// Router.server.route('/pt/:refer', function(params, req, res, next) { res.writeHead(302, {'Location': '/'}); res.end(); });

// Router.server.route('/pricing', function(params, req, res, next) { res.writeHead(302, {'Location': 'https://pricing.simitless.com'}); res.end(); });
Router.server.route('/jobs', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://apply.simitless.com'}); res.end(); });
Router.server.route('/invest', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://contact.simitless.com'}); res.end(); });
Router.server.route('/security', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://about.simitless.com/security/'}); res.end(); });
Router.server.route('/fr/security', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://about.simitless.fr/securite/'}); res.end(); });
Router.server.route('/features', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://about.simitless.com/features/'}); res.end(); });
Router.server.route('/fr/features', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://about.simitless.fr/fonctionalite/'}); res.end(); });
Router.server.route('/contact', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://contact.simitless.com'}); res.end(); });
Router.server.route('/blog', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://blog.simitless.com'}); res.end(); });
Router.server.route('/fr/blog', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://blog.simitless.fr'}); res.end(); });

Router.server.route('/blog/:slug', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://blog.simitless.com'}); res.end(); });
Router.server.route('fr/blog/:slug', function(params, req, res, next) { res.writeHead(301, {'Location': 'https://blog.simitless.fr'}); res.end(); });


Router.server.route('/webhooks/', function(params, req, res, next) { res.writeHead(200, "."); res.end(); });
Router.server.route('/webhooks/test', function(params, req, res, next) { console.log({params}); res.writeHead(200, "test done."); res.end(); });
