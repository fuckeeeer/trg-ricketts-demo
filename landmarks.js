/*
 * Точки для цефалометрического анализа по Ricketts.
 * Координаты точек хранятся в пикселях исходного изображения (x вправо, y вниз).
 */
(function (root) {
  const LANDMARKS = [
    {
      id: 'N',
      label: 'N',
      name: 'Нейзион (Nasion)',
      hint: 'Наиболее передняя точка лобно-носового шва (место соединения лобной и носовой костей).',
      group: 'skull'
    },
    {
      id: 'Ba',
      label: 'Ba',
      name: 'Базион (Basion)',
      hint: 'Нижняя точка переднего края большого затылочного отверстия (на скате черепа).',
      group: 'skull'
    },
    {
      id: 'Pt',
      label: 'Pt',
      name: 'Птеригоид (Pt)',
      hint: 'Точка у птеригомаксиллярной щели (основание крыловидного отростка).',
      group: 'skull'
    },
    {
      id: 'Or',
      label: 'Or',
      name: 'Орбитале (Orbitale)',
      hint: 'Самая нижняя точка нижнего края глазницы.',
      group: 'skull'
    },
    {
      id: 'Po',
      label: 'Po',
      name: 'Порион (Porion)',
      hint: 'Верхняя точка наружного слухового прохода.',
      group: 'skull'
    },
    {
      id: 'A',
      label: 'A',
      name: 'Точка A (Subspinale)',
      hint: 'Наиболее глубокая точка на переднем контуре альвеолярного отростка верхней челюсти.',
      group: 'maxilla'
    },
    {
      id: 'ANS',
      label: 'ANS',
      name: 'Передняя носовая ость (ANS)',
      hint: 'Передний выступ верхней челюсти по средней линии.',
      group: 'maxilla'
    },
    {
      id: 'U6',
      label: 'U6',
      name: 'Верхний первый моляр (U6)',
      hint: 'Дистальная точка контура коронки верхнего первого моляра.',
      group: 'teeth'
    },
    {
      id: 'Pog',
      label: 'Pog',
      name: 'Погонион (Pogonion)',
      hint: 'Наиболее передняя точка подбородочного выступа.',
      group: 'mandible'
    },
    {
      id: 'Gn',
      label: 'Gn',
      name: 'Гнатион (Gnathion)',
      hint: 'Наиболее передняя-нижняя точка подбородка (середина между Pog и Me по контуру).',
      group: 'mandible'
    },
    {
      id: 'Me',
      label: 'Me',
      name: 'Ментон (Menton)',
      hint: 'Самая нижняя точка симфиза нижней челюсти.',
      group: 'mandible'
    },
    {
      id: 'Go',
      label: 'Go',
      name: 'Гонион (Gonion)',
      hint: 'Точка угла нижней челюсти (пересечение касательных к ветви и телу челюсти).',
      group: 'mandible'
    },
    {
      id: 'Xi',
      label: 'Xi',
      name: 'Точка Xi',
      hint: 'Центр ветви нижней челюсти (геометрический центр области ветви).',
      group: 'mandible'
    },
    {
      id: 'Pm',
      label: 'Pm',
      name: 'Супрапогонион (Pm)',
      hint: 'Точка перегиба переднего контура симфиза ниже точки B (protuberantia menti).',
      group: 'mandible'
    },
    {
      id: 'DC',
      label: 'DC',
      name: 'Центр мыщелка (DC)',
      hint: 'Центр головки мыщелкового отростка нижней челюсти.',
      group: 'mandible'
    },
    {
      id: 'L1',
      label: 'L1',
      name: 'Режущий край нижнего резца',
      hint: 'Верхушка коронки наиболее выступающего нижнего центрального резца.',
      group: 'teeth'
    },
    {
      id: 'L1a',
      label: 'L1a',
      name: 'Верхушка корня нижнего резца',
      hint: 'Верхушка (apex) корня того же нижнего центрального резца.',
      group: 'teeth'
    }
  ];

  const GROUPS = {
    skull: { color: '#2563eb', title: 'Череп / основание' },
    maxilla: { color: '#0891b2', title: 'Верхняя челюсть' },
    mandible: { color: '#d97706', title: 'Нижняя челюсть' },
    teeth: { color: '#db2777', title: 'Зубы' }
  };

  const map = {};
  LANDMARKS.forEach(function (lm) { map[lm.id] = lm; });

  root.TRG = root.TRG || {};
  root.TRG.LANDMARKS = LANDMARKS;
  root.TRG.LANDMARK_MAP = map;
  root.TRG.LANDMARK_GROUPS = GROUPS;
})(typeof window !== 'undefined' ? window : globalThis);
