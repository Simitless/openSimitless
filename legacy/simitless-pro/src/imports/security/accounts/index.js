import { Router } from '/imports/router/';
// import { Locale } from '/imports/locales/';


//https://atmospherejs.com/useraccounts/flow-routing

// .configureRoute('changePwd', {
//   path: '/:locale?/change-password',
// });
// .configureRoute('enrollAccount', {
//   path: '/:locale?/enroll-account',
// });
// .configureRoute('resetPwd', {
//   path: '/:locale?/reset-password',
// });
// .configureRoute('verifyEmail', {
//   path: '/:locale?/verify-email',
// });



// Router.buildroute({
//   url: '/sign-up',
//   name: 'signUp',
//   imports: routerImports
// });

// Router.buildroute({
//   url: '/send-again',
//   name: 'resendVerificationEmail',
//   imports: routerImports
// });

const signin = '/?ls=sign-in';
const signup = '/?ls=sign-up';

Router.buildroute({url: '/login', redir: signin});
Router.buildroute({url: '/log-in', redir: signin});
Router.buildroute({url: '/signin', redir: signin});
Router.buildroute({url: '/log', redir: signin});
Router.buildroute({url: '/sign-in', redir: signin});

Router.buildroute({url: '/signup', redir: signup});
Router.buildroute({url: '/register', redir: signup});
Router.buildroute({url: '/newuser', redir: signup});
Router.buildroute({url: '/sign-up', redir: signup});

Router.buildroute({url: '/send-again', redir: '/user/security/email'});
Router.buildroute({url: '/user/security/resend',redir: '/user/security/email'});
Router.buildroute({url: '/.well-known/change-password', redir: '/user/security/password'});
Router.buildroute({url: '/.well-known/delete-account', redir: '/user/security/delete'});
Router.buildroute({url: '/.well-known/request-user-data', redir: '/user/activity'}); // TODO not exactly what it should be

Router.buildroute({ url: '/forgot-password', redir: '/?ls=forgot-password'});
Router.buildroute({ url: '/user/security/forgot', redir: '/?ls=forgot-password'});

Router.buildroute({url: '/it/', redir: '/en/'});
Router.buildroute({url: '/de/', redir: '/en/'});
Router.buildroute({url: '/es/', redir: '/en/'});
Router.buildroute({url: '/pt/', redir: '/en/'});
Router.buildroute({url: '/ie/', redir: '/en/'});
