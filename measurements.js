/*
 * Расчёт цефалометрических показателей по Ricketts и формирование текста заключения.
 *
 * Все координаты — в пикселях исходного изображения (x вправо, y вниз).
 * Углы возвращаются в градусах (0..180), линейные величины — в пикселях,
 * затем переводятся в мм делением на pxPerMm.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TRG = root.TRG || {};
    Object.assign(root.TRG, factory());
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEG = 180 / Math.PI;

  function vec(a, b) {
    return { x: b.x - a.x, y: b.y - a.y };
  }
  function len(v) {
    return Math.hypot(v.x, v.y);
  }
  function dot(a, b) {
    return a.x * b.x + a.y * b.y;
  }
  function cross(a, b) {
    return a.x * b.y - a.y * b.x;
  }

  /** Угол между векторами 0..180°. */
  function angleBetweenVectors(a, b) {
    if (!a || !b || len(a) === 0 || len(b) === 0) return null;
    return Math.atan2(Math.abs(cross(a, b)), dot(a, b)) * DEG;
  }

  /** Угол при вершине vertex между лучами vertex→p1 и vertex→p2. */
  function angleAt(vertex, p1, p2) {
    return angleBetweenVectors(vec(vertex, p1), vec(vertex, p2));
  }

  /** Острый угол между двумя прямыми (0..90°). */
  function acuteAngleBetweenLines(p1, p2, q1, q2) {
    const a = angleBetweenVectors(vec(p1, p2), vec(q1, q2));
    if (a == null) return null;
    return a > 90 ? 180 - a : a;
  }

  /** Направление лица: +1 — лицом вправо, −1 — лицом влево. */
  function facingSign(points) {
    const N = points.N;
    const Ba = points.Ba;
    if (N && Ba && Math.abs(N.x - Ba.x) > 1e-6) return N.x > Ba.x ? 1 : -1;
    const Or = points.Or;
    const Po = points.Po;
    if (Or && Po && Math.abs(Or.x - Po.x) > 1e-6) return Or.x > Po.x ? 1 : -1;
    return 1;
  }

  /**
   * Расстояние со знаком от точки до прямой AB (в пикселях).
   * Положительное значение — точка кпереди (антериальнее) от прямой.
   */
  function signedAnteriorDistance(point, lineA, lineB, facing) {
    const v = vec(lineA, lineB);
    const w = vec(lineA, point);
    const L = len(v);
    if (!L) return null;
    return ((-cross(v, w)) / L) * facing;
  }

  /**
   * Проекция вектора (from→to) на направление FH (Po→Or), в пикселях.
   * Положительное значение — кпереди по FH.
   */
  function projectionOnFH(from, to, Po, Or) {
    const fh = vec(Po, Or);
    const L = len(fh);
    if (!L) return null;
    const u = { x: fh.x / L, y: fh.y / L };
    return dot(vec(from, to), u);
  }

  const MEASUREMENTS = [
    {
      id: 'facialAxis',
      name: 'Лицевая ось',
      shortName: 'Лицевая ось',
      formula: 'Угол между основанием черепа Ba–N и лицевой осью Pt–Gn (180° − угол между направлениями Ba→N и Pt→Gn)',
      unit: '°',
      norm: 90,
      tol: 3,
      requires: ['N', 'Ba', 'Pt', 'Gn'],
      interpret: {
        high: 'тенденция к горизонтальному (брахифациальному) типу роста, передняя ротация нижней челюсти',
        low: 'тенденция к вертикальному (долихофациальному) типу роста, задняя ротация нижней челюсти'
      },
      compute: function (p) {
        const a = angleBetweenVectors(vec(p.Ba, p.N), vec(p.Pt, p.Gn));
        return a == null ? null : 180 - a;
      }
    },
    {
      id: 'facialDepth',
      name: 'Глубина лица',
      shortName: 'Глубина лица',
      formula: 'Угол между франкфуртской горизонталью (Po–Or) и лицевой плоскостью N–Pog (направление Pog→N)',
      unit: '°',
      norm: 87,
      tol: 3,
      requires: ['Po', 'Or', 'N', 'Pog'],
      interpret: {
        high: 'подбородок смещён кпереди (прогнатическое положение нижней челюсти)',
        low: 'подбородок смещён кзади (ретрогнатическое положение нижней челюсти)'
      },
      compute: function (p) {
        return angleBetweenVectors(vec(p.Po, p.Or), vec(p.Pog, p.N));
      }
    },
    {
      id: 'mandibularPlane',
      name: 'Плоскость нижней челюсти (к FH)',
      shortName: 'Плоскость НЧ (к FH)',
      formula: 'Угол между FH (Po–Or) и плоскостью нижней челюсти (Go–Me)',
      unit: '°',
      norm: 26,
      tol: 4,
      requires: ['Po', 'Or', 'Go', 'Me'],
      interpret: {
        high: 'увеличение угла — тенденция к гипердивергентному (вертикальному) типу роста',
        low: 'уменьшение угла — тенденция к гиподивергентному (горизонтальному) типу роста'
      },
      compute: function (p) {
        return angleBetweenVectors(vec(p.Po, p.Or), vec(p.Go, p.Me));
      }
    },
    {
      id: 'mandibularArc',
      name: 'Дуга нижней челюсти (DC–Xi–Pm)',
      shortName: 'Дуга нижней челюсти',
      formula: 'Угол между осями DC–Xi и Xi–Pm: 180° − ∠DC–Xi–Pm при вершине Xi',
      unit: '°',
      norm: 26,
      tol: 4,
      requires: ['DC', 'Xi', 'Pm'],
      interpret: {
        high: 'увеличенная дуга — тенденция к передней (против часовой стрелки) ротации нижней челюсти',
        low: 'уменьшенная дуга — тенденция к задней (по часовой стрелке) ротации нижней челюсти'
      },
      compute: function (p) {
        const a = angleAt(p.Xi, p.DC, p.Pm);
        return a == null ? null : 180 - a;
      }
    },
    {
      id: 'convexity',
      name: 'Выпуклость точки A (к N–Pog)',
      shortName: 'Выпуклость точки A',
      formula: 'Расстояние от точки A до линии N–Pog; положительное — кпереди (выпуклый профиль)',
      unit: 'мм',
      norm: 2,
      tol: 2,
      requires: ['A', 'N', 'Pog'],
      mm: true,
      interpret: {
        high: 'увеличенная выпуклость профиля — тенденция к скелетному классу II (точка A кпереди от N–Pog)',
        low: 'уменьшенная или отрицательная выпуклость — тенденция к скелетному классу III (точка A кзади от N–Pog)'
      },
      compute: function (p, ctx) {
        return signedAnteriorDistance(p.A, p.N, p.Pog, ctx.facing);
      }
    },
    {
      id: 'lowerFacialHeight',
      name: 'Нижняя высота лица (ANS–Xi–Pog)',
      shortName: 'Нижняя высота лица',
      formula: 'Угол ANS–Xi–Pog при вершине Xi',
      unit: '°',
      norm: 45,
      tol: 4,
      requires: ['ANS', 'Xi', 'Pog'],
      interpret: {
        high: 'увеличенная нижняя высота лица — тенденция к вертикальному типу роста',
        low: 'уменьшенная нижняя высота лица — тенденция к горизонтальному типу роста'
      },
      compute: function (p) {
        return angleAt(p.Xi, p.ANS, p.Pog);
      }
    },
    {
      id: 'lowerIncisorAPog',
      name: 'Нижний резец к A–Pog',
      shortName: 'Нижний резец к A–Pog',
      formula: 'Расстояние от режущего края L1 до линии A–Pog; положительное — кпереди',
      unit: 'мм',
      norm: 1,
      tol: 2,
      requires: ['L1', 'A', 'Pog'],
      mm: true,
      interpret: {
        high: 'нижний резец расположен кпереди относительно A–Pog (протрузия)',
        low: 'нижний резец расположен кзади относительно A–Pog (ретрузия)'
      },
      compute: function (p, ctx) {
        return signedAnteriorDistance(p.L1, p.A, p.Pog, ctx.facing);
      }
    },
    {
      id: 'lowerIncisorInclination',
      name: 'Наклон нижнего резца',
      shortName: 'Наклон нижнего резца',
      formula: 'Острый угол между осью нижнего резца (L1a–L1) и линией A–Pog',
      unit: '°',
      norm: 22,
      tol: 4,
      requires: ['L1', 'L1a', 'A', 'Pog'],
      interpret: {
        high: 'увеличенный наклон — тенденция к протрузии (вестибулярному положению) нижних резцов',
        low: 'уменьшенный наклон — тенденция к ретрузии (оральному положению) нижних резцов'
      },
      compute: function (p) {
        return acuteAngleBetweenLines(p.L1a, p.L1, p.A, p.Pog);
      }
    },
    {
      id: 'upperMolarPosition',
      name: 'Позиция верхнего моляра',
      shortName: 'Позиция верхнего моляра',
      formula: 'Расстояние от PTV (через Pt перпендикулярно FH) до дистальной поверхности U6 вдоль FH; положительное — U6 кпереди (мезиальнее) от PTV',
      unit: 'мм',
      norm: 3,
      tol: 2,
      requires: ['U6', 'Pt', 'Po', 'Or'],
      mm: true,
      interpret: {
        high: 'верхний первый моляр расположен кпереди (мезиальнее) относительно PTV',
        low: 'верхний первый моляр расположен кзади (дистальнее) относительно PTV'
      },
      compute: function (p) {
        return projectionOnFH(p.Pt, p.U6, p.Po, p.Or);
      }
    }
  ];

  function fmtNumber(v, digits) {
    if (v == null || !isFinite(v)) return '—';
    return Number(v).toFixed(digits == null ? 1 : digits).replace('.', ',');
  }

  function formatValue(value, unit) {
    if (value == null || !isFinite(value)) return '—';
    return fmtNumber(value, 1) + (unit === '°' ? '°' : ' мм');
  }

  function formatNorm(m) {
    const sign = m.tol >= 0 ? '±' : '';
    return fmtNumber(m.norm, 1) + (m.unit === '°' ? '°' : ' мм') + ' ' + sign + ' ' + fmtNumber(m.tol, 1) + (m.unit === '°' ? '°' : ' мм');
  }

  /**
   * Считает все показатели.
   * @param {Object} points — { id: {x, y} }
   * @param {number|null} pxPerMm — сколько пикселей в 1 мм (null, если не откалибровано)
   */
  function computeAll(points, pxPerMm) {
    points = points || {};
    const facing = facingSign(points);
    return MEASUREMENTS.map(function (m) {
      const missing = m.requires.filter(function (id) { return !points[id]; });
      const res = {
        id: m.id,
        name: m.name,
        shortName: m.shortName,
        formula: m.formula,
        unit: m.unit,
        norm: m.norm,
        tol: m.tol,
        normDisplay: formatNorm(m),
        requires: m.requires,
        missing: missing,
        value: null,
        valuePx: null,
        display: '—',
        status: 'unknown',
        note: '',
        deviation: null,
        interpretation: ''
      };

      if (missing.length) {
        res.note = 'Не хватает точек: ' + missing.join(', ');
        return res;
      }

      const raw = m.compute(points, { facing: facing });
      if (raw == null || !isFinite(raw)) {
        res.note = 'Не удалось вычислить';
        return res;
      }

      let value;
      if (m.mm) {
        res.valuePx = raw;
        if (!pxPerMm || !(pxPerMm > 0)) {
          res.status = 'uncalibrated';
          res.note = 'Нужна калибровка масштаба';
          res.display = '—';
          return res;
        }
        value = raw / pxPerMm;
      } else {
        value = raw;
      }

      res.value = value;
      res.display = formatValue(value, m.unit);
      const lo = m.norm - m.tol;
      const hi = m.norm + m.tol;
      res.range = [lo, hi];
      res.deviation = value - m.norm;

      if (value < lo) res.status = 'low';
      else if (value > hi) res.status = 'high';
      else res.status = 'normal';

      if (m.interpret && (res.status === 'low' || res.status === 'high')) {
        res.interpretation = m.interpret[res.status] || '';
      }

      return res;
    });
  }

  function statusWord(r) {
    if (r.status === 'normal') return 'в пределах нормы';
    if (r.status === 'low') return 'ниже нормы';
    if (r.status === 'high') return 'выше нормы';
    if (r.status === 'uncalibrated') return 'не рассчитано (нужна калибровка)';
    if (r.status === 'unknown') {
      if (r.missing && r.missing.length) return 'не рассчитано (нет точек: ' + r.missing.join(', ') + ')';
      return 'не рассчитано';
    }
    return '—';
  }

  function statusDetail(r) {
    if (r.status === 'normal') return 'в пределах нормы';
    const unitTxt = r.unit === '°' ? '°' : ' мм';
    if (r.status === 'low') return 'ниже нормы на ' + fmtNumber(Math.abs(r.deviation), 1) + unitTxt;
    if (r.status === 'high') return 'выше нормы на ' + fmtNumber(r.deviation, 1) + unitTxt;
    if (r.status === 'uncalibrated') return 'нужна калибровка масштаба';
    if (r.status === 'unknown' && r.missing && r.missing.length) return 'не хватает точек: ' + r.missing.join(', ');
    return 'не рассчитано';
  }

  /**
   * Формирует текст заключения по результатам.
   * Возвращает { summary, deviations[], normal[], uncalculated[], text }.
   */
  function buildConclusion(results) {
    const calculated = results.filter(function (r) {
      return r.status === 'normal' || r.status === 'low' || r.status === 'high';
    });
    const normal = calculated.filter(function (r) { return r.status === 'normal'; });
    const deviations = calculated.filter(function (r) { return r.status === 'low' || r.status === 'high'; });
    const uncalculated = results.filter(function (r) { return r.status !== 'normal' && r.status !== 'low' && r.status !== 'high'; });

    const lines = [];
    lines.push('Заключение по Ricketts (демо, не диагноз)');
    lines.push('Рассчитано показателей: ' + calculated.length + ' из ' + results.length + '.');
    if (deviations.length === 0 && calculated.length > 0) {
      lines.push('Все рассчитанные показатели находятся в пределах нормы.');
    } else if (deviations.length > 0) {
      lines.push('Отклонения от нормы (' + deviations.length + '):');
      deviations.forEach(function (r) {
        lines.push('• ' + r.name + ': ' + r.display + ' — ' + statusDetail(r) + ' (норма ' + r.normDisplay + ').');
        if (r.interpretation) lines.push('   Возможная тенденция: ' + r.interpretation + '.');
      });
      if (normal.length) {
        lines.push('В пределах нормы: ' + normal.map(function (r) { return r.shortName + ' (' + r.display + ')'; }).join('; ') + '.');
      }
    } else {
      lines.push('Пока недостаточно данных для заключения — расставьте точки и при необходимости задайте масштаб.');
    }

    if (uncalculated.length) {
      lines.push('Не рассчитано:');
      uncalculated.forEach(function (r) {
        lines.push('• ' + r.name + ': ' + statusWord(r) + '.');
      });
    }

    lines.push('');
    lines.push('Возможные тенденции отражают общие закономерности анализа по Ricketts и не являются диагнозом: интерпретация зависит от клинической картины, возраста и должна быть проверена врачом-ортодонтом.');
    lines.push('Демонстрационный расчёт для личного использования. Не является медицинским заключением или диагнозом.');

    return {
      summary: {
        total: results.length,
        calculated: calculated.length,
        normal: normal.length,
        deviations: deviations.length,
        uncalculated: uncalculated.length
      },
      normal: normal,
      deviations: deviations,
      uncalculated: uncalculated,
      text: lines.join('\n')
    };
  }

  return {
    MEASUREMENTS: MEASUREMENTS,
    computeAll: computeAll,
    buildConclusion: buildConclusion,
    helpers: {
      vec: vec,
      len: len,
      dot: dot,
      cross: cross,
      angleBetweenVectors: angleBetweenVectors,
      angleAt: angleAt,
      acuteAngleBetweenLines: acuteAngleBetweenLines,
      facingSign: facingSign,
      signedAnteriorDistance: signedAnteriorDistance,
      projectionOnFH: projectionOnFH,
      fmtNumber: fmtNumber,
      formatValue: formatValue,
      formatNorm: formatNorm,
      statusWord: statusWord,
      statusDetail: statusDetail
    }
  };
});
