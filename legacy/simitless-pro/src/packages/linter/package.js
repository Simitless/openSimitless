Package.describe({
    name: 'simitless:linter', // inspired from https://github.com/East5th/check-checker/
    version: '0.2.1',
    summary: 'An eslint based check checker.',
});

Package.registerBuildPlugin({
    name: 'simitless-linter',
    sources: ['linter.js'],
    npmDependencies: {
      'eslint': '2.2.0',
      'babel-eslint': '5.0.0'
    }
});

Package.onUse(function(api) {
    api.use('isobuild:linter-plugin@1.0.0');
});
