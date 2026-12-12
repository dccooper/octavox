// GitHub Pages serves at /octavox/; dev stays at / so local links don't change
export default ({ command, isPreview }: { command: string; isPreview?: boolean }) => ({
  base: command === 'build' || isPreview ? '/octavox/' : '/',
  publicDir: 'songs'
});
