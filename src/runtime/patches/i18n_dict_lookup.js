  function isExemptKey(s) {
    if (!s) return false;
    const sNorm = (s.indexOf('\u2019') !== -1 || s.indexOf('\u2018') !== -1 ? s.replace(RE_CURLY_APOS, "'") : s).trim();
    const low = sNorm.toLowerCase();
    if (EXEMPT_LOWER_SET.has(low)) return true;
    const bare = low.replace(/[.:…]+$/, '').trim();
    return bare ? EXEMPT_LOWER_SET.has(bare) : false;
  }

  function userOverrideLookupCore(s) {
    if (USER_OVERRIDE_EXACT.size === 0 || !s) return undefined;
    const ovExact = USER_OVERRIDE_EXACT.get(s);
    if (typeof ovExact === 'string') return ovExact;
    const sNorm = s.indexOf('\u2019') !== -1 || s.indexOf('\u2018') !== -1 ? s.replace(RE_CURLY_APOS, "'") : s;
    if (sNorm !== s) {
      const ovNorm = USER_OVERRIDE_EXACT.get(sNorm);
      if (typeof ovNorm === 'string') return ovNorm;
    }
    const ovApos = USER_OVERRIDE_APOS.get(sNorm);
    if (typeof ovApos === 'string') return ovApos;
    const c0 = sNorm.charCodeAt(0);
    if (c0 >= 65 && c0 <= 90) {
      return USER_OVERRIDE_CI.get(sNorm.toLowerCase());
    }
    return undefined;
  }

  function dictLookupCore(s) {
    if (isExemptKey(s)) return undefined;
    const ovHit = userOverrideLookupCore(s);
    if (typeof ovHit === 'string') return ovHit;
    const exact = DICT[s];