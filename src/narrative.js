// 8-Act Industrial Design Monograph — Sincere CMF & Ergonomics Narrative
// Act 00: Continuous Scroll-Reveal Story Prelude (Pure Creative Coding, Zero 3D Model)
// Acts 01-06: Centered Hero Reveal -> Macro Auto-Rotate & Zoom Focus -> Dynamic Negative-Space Copy
// Act 07: Serene Darkroom Sculptural Epilogue

export const PRELUDE_STAGES = [
  {
    eyebrow: 'XBOX 无线控制器 · 设计观察',
    title: '不必低头',
    isHero: true,
    paragraphs: [
      '玩游戏的时候，眼睛一直盯着屏幕，手指却很少按错。',
      '一个好用的手柄，就是让你拿起来之后，根本不用低头去找按键。'
    ],
    era: -1
  },
  {
    eyebrow: '2001 · 初代 DUKE',
    title: '一上来其实做砸了',
    body: '2001 年初代 Xbox 发售时，供应商没法把主板做小，设计师只好硬着头皮套了个大壳。这只叫“Duke”的手柄大到亚洲玩家几乎握不住，当年直接被评为年度败笔。',
    era: 0
  },
  {
    eyebrow: '2002 — 2013 · 慢慢改顺',
    title: '把凸出来的东西收回去',
    body: '微软很快把主板拆开做出了更合手的 S 型；到了 360 这一代，非对称摇杆和弧形扳机定下基调；再到 Xbox One，背后凸出的电池仓也终于收进了壳体里面。',
    era: 2
  },
  {
    eyebrow: '2020 · SERIES X|S',
    title: '连八岁孩子也能握稳',
    body: '到了这一代，设计师 Ryan Whitaker 拿着八岁孩子的手型数据做参照，把肩键修圆、扳机收窄了一点点。大人的手不觉得空，小手也刚好够得着。',
    era: 3,
    cta: '看看这只手柄'
  }
]

export const CHAPTERS = [
  {
    id: 'prelude',
    short: '序',
    name: '不必低头',
    beats: PRELUDE_STAGES.map((s, i) => ({
      anchor: 'prelude',
      preludeIdx: i,
      era: s.era
    }))
  },
  {
    id: 'reveal',
    short: '01',
    name: '整体观感',
    beats: [
      {
        anchor: 'tc',
        eyebrow: '01 · 整体观感',
        title: '哑光炭黑，与恰到好处的收敛',
        paragraphs: [
          '整只手柄以哑光炭黑为主调，只用局部高光和微粒晒纹区分触区。',
          '拿在手里不显张扬，所有曲面都在顺着手指的弯度走。'
        ],
        focus: 'hero'
      }
    ]
  },
  {
    id: 'sticks',
    short: '02',
    name: '摇杆布局',
    beats: [
      {
        anchor: 'tc',
        eyebrow: '02 · 摇杆布局',
        title: '看着歪，其实是对齐的',
        paragraphs: [
          '两根摇杆一高一低，但左摇杆其实和右边的四颗面键在同一条水平线上。',
          '玩游戏时左拇指推摇杆、右拇指按面键，刚好都停在最省力的弧度上。'
        ],
        focus: 'sticksTop'
      },
      {
        anchor: 'tr',
        eyebrow: '右摇杆位置',
        title: '拇指不用换握，顺势一收',
        paragraphs: [
          '要转视角时，右拇指顺着掌根往里收一点，\n就正好搭在右摇杆的凹面上。',
          '整个过程手掌不用挪位，边跑边转视角很自然。'
        ],
        focus: 'stickR'
      }
    ]
  },
  {
    id: 'tactile',
    short: '03',
    name: '面键与方向',
    beats: [
      {
        anchor: 'tl',
        eyebrow: '03 · 四颗面键',
        title: '先看颜色，久了靠手感',
        paragraphs: [
          '绿 A、红 B、蓝 X、黄 Y 在黑色底面上很醒目，\n亮面键帽与哑光前壳拉开触感层次。',
          '刚上手靠颜色认键，玩熟了只凭拇指滑过的距离和微弧顶面就能盲按。'
        ],
        focus: 'abxy',
        instrument: 'abxy-lab'
      },
      {
        anchor: 'tr',
        eyebrow: '混合式方向键',
        title: '有十字的准头，也有圆盘的顺',
        paragraphs: [
          '中间是高出一点的十字棱线，周围垫了一圈微凹的八面浅盘。',
          '选菜单时上下左右不会按串，打格斗游戏搓斜方向时，\n拇指贴着切面一滑就过去了。'
        ],
        focus: 'dpad',
        instrument: 'dpad-lab'
      }
    ]
  },
  {
    id: 'shoulders',
    short: '04',
    name: '肩键与扳机',
    beats: [
      {
        anchor: 'bc',
        eyebrow: '04 · 肩键与扳机',
        title: '同一根食指，干两件不同的事',
        paragraphs: [
          '上沿的肩键和下面的扳机紧挨着。',
          '食指不用离开原来位置，指节轻压就能点按肩键，指腹自然回勾就贴在扳机上。'
        ],
        focus: 'shouldersAll'
      },
      {
        anchor: 'bl',
        eyebrow: '手感分工',
        title: '一下是一下，轻重有分寸',
        paragraphs: [
          '肩键负责换挡、切武器这种干脆的触发；扳机则有长行程，\n像油门一样能控制轻重。',
          '两者表面都做了细密晒纹，出汗也不容易打滑。'
        ],
        focus: 'shoulderR'
      }
    ]
  },
  {
    id: 'grips',
    short: '05',
    name: '背面握把',
    beats: [
      {
        anchor: 'tc',
        eyebrow: '05 · 背面握把',
        title: '真正吃力的，是后面这三根手指',
        paragraphs: [
          '拇指和食指都在前面忙，真正托住手柄重量的，是背面的握把曲面。',
          '中段微微收窄、底部向外展开，手掌不用死攥就能挂稳。'
        ],
        focus: 'rearAll'
      },
      {
        anchor: 'tr',
        eyebrow: '模具微粒晒纹',
        title: '不贴橡胶，照样防滑耐用',
        paragraphs: [
          '握把背面直接通过模具做出了细密的微粒纹理，\n靠颗粒撑开手汗水膜。',
          '比起容易老化发黏的包胶，\n这种一体成型的硬质晒纹既防滑，用久了也干爽耐看。'
        ],
        focus: 'rearGripL',
        instrument: 'grip-lab'
      }
    ]
  },
  {
    id: 'xray',
    short: '06',
    name: '内部结构',
    beats: [
      {
        anchor: 'tl',
        eyebrow: '06 · 内部结构',
        title: '按下去有回弹，震起来有分量',
        paragraphs: [
          '拆开外壳看，胶垫、摇杆模组和主板\n把手指的动作送进游戏。',
          '握把里的偏心马达又把路面颠簸和碰撞\n变成震动，传回掌心。'
        ],
        focus: 'xrayFull',
        bladeTarget: 0.56,
        explodeTarget: 0.90
      },
      {
        anchor: 'tl',
        eyebrow: '各司其职',
        title: '好手感，是里面一层层垫出来的',
        paragraphs: [
          '弹性胶垫决定按键干不干脆，双轴电位器决定摇杆跟不跟手，左右不对称的偏心配重决定震动细不细腻。',
          '玩家喜欢这只手柄，归根结底是这几层配合得足够老实。'
        ],
        focus: 'xrayFull',
        bladeTarget: 0.52,
        explodeTarget: 0.96,
        instrument: 'xray-lab'
      }
    ]
  },
  {
    id: 'finale',
    short: '终',
    name: '隐身的设计',
    beats: [
      {
        anchor: 'epilogue',
        eyebrow: 'XBOX 无线控制器 · 设计观察',
        title: '好设计，就是让你忘了手里还拿着它。',
        paragraphs: [
          '从最初笨重的妥协，到后来每一处曲面、晒纹与键程的取舍，\n这只手柄二十年只做了一件事：'
        ],
        emphasis: '把注意力完整地留给游戏本身。',
        focus: 'epilogue',
        inlineAction: 'epilogue-actions'
      }
    ]
  }
]

export const ERAS = [
  {
    year: '2001',
    code: 'DUKE',
    note: '未折叠整板 · 宽 172mm',
    widthScale: 1.24,
    heightScale: 1.20,
    waistPinch: 0.14,
    shoulderRound: 0.24,
    gripFlare: 1.20
  },
  {
    year: '2002',
    code: 'S-TYPE',
    note: '拆分主板 · 廓形骤减 18%',
    widthScale: 1.12,
    heightScale: 1.10,
    waistPinch: 0.34,
    shoulderRound: 0.45,
    gripFlare: 1.09
  },
  {
    year: '2005',
    code: '360 / ONE',
    note: '非对称定型 · 弧形模拟扳机',
    widthScale: 1.05,
    heightScale: 1.04,
    waistPinch: 0.56,
    shoulderRound: 0.68,
    gripFlare: 1.04
  },
  {
    year: '2020',
    code: 'SERIES X|S',
    note: '适配八岁手型 · 微粒晒纹',
    widthScale: 1.0,
    heightScale: 1.0,
    waistPinch: 0.72,
    shoulderRound: 0.92,
    gripFlare: 1.0
  }
]

export const ORGANS = [
  { id: 0, label: '全层剖视', brief: '外壳、胶垫、主板与马达各司其职' },
  { id: 1, label: '弹性胶垫', brief: '硅胶碗受压变形，决定按键干脆的回弹边界' },
  { id: 2, label: '双轴模组', brief: '正交采集横向与纵向偏转，合成 360° 摇杆方向' },
  { id: 3, label: '偏心马达', brief: '左右不对称配重高速转动，把路面质感传回掌心' }
]

export const ABXY_META = {
  A: { color: '#8EE63C', freq: 523.25 },
  B: { color: '#F25444', freq: 440.00 },
  X: { color: '#3FA9F5', freq: 587.33 },
  Y: { color: '#F7CA36', freq: 659.25 }
}
