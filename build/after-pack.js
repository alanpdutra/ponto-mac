const { execFileSync } = require('child_process');

const ATTRIBUTES_TO_REMOVE = [
  'com.apple.provenance',
  'com.apple.FinderInfo',
  'com.apple.ResourceFork',
  'com.apple.fileprovider.fpfs#P'
];

exports.default = async function afterPack(context) {
  if (process.platform !== 'darwin') return;

  for (const attribute of ATTRIBUTES_TO_REMOVE) {
    try {
      execFileSync('xattr', ['-r', '-d', attribute, context.appOutDir], {
        stdio: 'ignore'
      });
    } catch (error) {
      // xattr exits non-zero when a file does not have the attribute.
    }
  }

  try {
    execFileSync('xattr', ['-cr', context.appOutDir], {
      stdio: 'ignore'
    });
  } catch (error) {
    // Keep packaging best-effort; codesign will surface real failures.
  }
};
