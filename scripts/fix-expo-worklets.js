const fs = require('fs');
const path = require('path');

const cmakePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-modules-core',
  'android',
  'cmake',
  'worklets.cmake'
);

if (!fs.existsSync(cmakePath)) {
  process.exit(0);
}

let content = fs.readFileSync(cmakePath, 'utf8');
if (content.includes('WORKLETS_STABLE_API_TARGET')) {
  process.exit(0);
}

const definition = `
target_compile_definitions(
  expo-modules-worklets
  PRIVATE
  WORKLETS_STABLE_API_TARGET="0.15.0"
)
`;

content = content.replace(
  'use_expo_common(expo-modules-worklets)',
  `use_expo_common(expo-modules-worklets)\n${definition}`
);

fs.writeFileSync(cmakePath, content, 'utf8');
console.log('Patched expo-modules-core worklets.cmake with WORKLETS_STABLE_API_TARGET="0.15.0"');
