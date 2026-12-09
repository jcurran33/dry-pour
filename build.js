// Assembles the single-file app: node build.js
const fs = require('fs'), p = f => fs.readFileSync(__dirname + '/src/' + f, 'utf8');
const js = ['prelude.js', 'sim.js', 'game.js', 'score.js', 'render.js', 'input.js', 'track.js', 'camera.js', 'vphone.js', 'pours.js', 'test.js', 'ui.js'].map(p).join('\n');
fs.writeFileSync(__dirname + '/index.html', p('head.html') + '\n<script>\n(() => {\n\'use strict\';\n' + js + '})();\n</script>\n</body>\n</html>\n');
console.log('index.html', fs.statSync(__dirname + '/index.html').size, 'bytes');
