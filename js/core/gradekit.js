// Grades and their colours, shared by Marks entry, Marks database and the pages that follow.
// The school's own grading scale decides the grade; the colour runs from green (best) to red (lowest) along that scale,
// so a school with 5 grades or 8 grades gets the same smooth range without anyone choosing colours by hand.
(function(){
  const FALLBACK = [{ grade: 'A+', min: 90, max: 100 }, { grade: 'A', min: 80, max: 89.99 }, { grade: 'B', min: 70, max: 79.99 },
                    { grade: 'C', min: 60, max: 69.99 }, { grade: 'D', min: 50, max: 59.99 }, { grade: 'F', min: 0, max: 49.99 }];
  const hue = (i, n) => Math.round(145 - 140 * (n > 1 ? i / (n - 1) : 0));
  const K = ELF.gradekit = {
    PASS: 50,
    // scale: [{grade, min, max}] from the server (any order). Returns it best grade first, each with a hue.
    prepare(scale){
      const s = (scale && scale.length ? scale : FALLBACK).map(x => ({ grade: x.grade, min: Number(x.min), max: Number(x.max) })).sort((a, b) => b.min - a.min);
      s.forEach((g, i) => { g.hue = hue(i, s.length); });
      return s;
    },
    of(pct, scale){ if (pct == null || isNaN(pct)) return null; for (const g of scale) if (pct + 1e-9 >= g.min) return g; return scale[scale.length - 1]; },
    // put the grade colour on an element (CSS class "gk" reads --h)
    tint(node, g){ if (!node) return; if (g) { node.classList.add('gk'); node.style.setProperty('--h', g.hue); node.title = g.grade; } else { node.classList.remove('gk'); node.style.removeProperty('--h'); node.removeAttribute('title'); } }
  };
})();
