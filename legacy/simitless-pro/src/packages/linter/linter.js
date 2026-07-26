var eslint = Npm.require("eslint");

Plugin.registerLinter({
  extensions: ["js"],
  archMatching: "os"
}, function() {
  return new Linter();
});

function Linter() {
  this._cache = {};
  eslint.linter.defineRule('checks', function(context) {
    const methods = {};
    const publications = {};

    function addMethod(node) {
      if (node.arguments.length && node.arguments[0].properties) {
        node.arguments[0].properties.map(function(methodNode) {
          methods[methodNode.key.name || methodNode.key.value] = methodNode.value;
        });
      }
    }

    function addPublication(node) {
      if (node.arguments.length) {
        publications[node.arguments[0].value] = node.arguments[1];
      }
    }

    function getFunctionParams(func) {
      return (func.params || []).filter(function(param) {
          return param.type == 'Identifier';
        }).map(function(param) {
          return param.name;
        });
    }

    function testFunctions(type, map) {
      for(const name in map) {
        const node = map[name];
        const params = getFunctionParams(node);

        var body = node.body ? node.body.body : null;
        var checkMap = (body || []).reduce(function check(checkMap, node) {
          if (!node) {
            return checkMap;
          }
          switch (node.type) {
            case 'CallExpression':
              if (node.callee &&
                  node.callee.name == 'check' &&
                  node.arguments &&
                  node.arguments.length) {
                checkMap[node.arguments[0].name] = true;
              }
              break;
            case 'ExpressionStatement':
              check(checkMap, node.expression);
              break;
            case 'BlockStatement':
              (node.body || []).reduce(check, checkMap);
              break;
            case 'IfStatement':
              check(checkMap, node.test)
              break;
            case 'SequenceExpression':
              (node.expressions || []).reduce(check, checkMap);
              break;
            case 'BinaryExpression':
              // Should we do this?
              // Short circuiting can produce false negatives
              // e.g.:
              //   true || check(foo, String)
              check(checkMap, node.left);
              check(checkMap, node.right);
              break;
            case 'VariableDeclaration':
              (node.declarations || []).reduce(check, checkMap);
              break;
            case 'VariableDeclarator':
              check(checkMap, node.init);
              break;
          }
          return checkMap;
        }, {});

        params.map(function(param) {
          if (!checkMap[param]) {
            context.report(node.parent, type + ' \'' + name + '\' has an unchecked argument: ' + param);
          }
        });
      }
    }

    return {
      'CallExpression': function(node) {
        if (node.callee && node.callee.object && node.callee.object.name == 'Meteor') {
          if (!node.callee || !node.callee.property || !node.callee.property.name) {
            return;
          }
          switch (node.callee.property.name) {
            case 'methods': addMethod(node); break;
            case 'publish': addPublication(node); break;
          }
        }
      },
      'Program:exit': function() {
        testFunctions('Publication', publications);
        testFunctions('Method', methods);
      }
    };
  });
};

Linter.prototype.processFilesForPackage = function(files, options) {
  const packageName = files[0].getPackageName();
  if (!this._cache[packageName]) {
    this._cache[packageName] = {};
  }
  var cache = this._cache[packageName];
  var config = {
    rules: {
      checks: 1
    },
    parser: "babel-eslint"
  };
  files.forEach(function(file) {
    var source = file.getContentsAsString();
    var path = file.getPathInPackage();
    var results;
    if (cache[path] && cache[path].hash === file.getSourceHash()) {
      results = cache[path].results;
    }else{
      results = eslint.linter.verify(source, config, path);
      cache[path] = {
        results: results,
        hash: file.getSourceHash()
      };
    }
    results.forEach(function(result){
      if(result.message != "Parsing error: 'import' and 'export' may only appear at the top level"){ // falsly detected as wrong but accepted in meteor
        const isKnownPos = result.source.indexOf('await import');
        if(!(isKnownPos > -1 && isKnownPos+6 == result.column)){ // check if the issue is not an 'await import' as they seem to not be recognised by the linter
          file.error({
            message: result.message,
            line: result.line,
            column: result.column
          });
        }
      }//else{
      //  console.log("ignored 'import' parsing error");
      //}
    });
  });
};
