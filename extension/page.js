(function attach() {
  const { kernel } = window;
  if (!kernel?.regListener) {
    setTimeout(attach, 50);
    return;
  }
  const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
  const decode = (s) => String(s).replace(/&(lt|gt|quot|#39|amp);/g, (m) => ENTITIES[m]);
  // csTimer lists its scramble types in `scrdata`: [[group, [[name, type, length], ...]], ...].
  // The WCA group comes first, so official events get their short name ("4x4x4").
  const eventName = () => {
    try {
      const type = kernel.getProp('scrType');
      for (const [group, entries] of window.scrdata) {
        const entry = entries.find((e) => e[1] === type);
        if (entry) return decode(group === 'WCA' ? entry[0] : `${entry[0]} (${group})`);
      }
    } catch {
      // csTimer without scramble data: no event shown.
    }
    return undefined;
  };
  let stats = null;
  const post = () => {
    if (!stats) return;
    window.postMessage({
      source: 'cstimer-discord-rpc',
      payload: { event: eventName(), ...stats },
    }, window.location.origin);
  };
  kernel.regListener('discordRpc', 'avg', (_signal, value) => {
    const [avg1, avg2, , , , lastSolve] = value;
    stats = { avg1, avg2, last: lastSolve?.[0] };
    post();
  });
  kernel.regListener('discordRpc', 'property', post, /^scrType$/);
}());
