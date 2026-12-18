process.noAsar = true;
import { Arch, build, Platform } from 'electron-builder';

await build({
  targets: Platform.WINDOWS.createTarget(['nsis'], Arch.x64),
  publish: 'never'
});
