// ✏️ 网站的所有文字内容都在这里改，不用动组件代码

export const site = {
  title: '数据库',
  tagline: '苏威加油，一起创造有趣的东西',
  intro: '我们是一个小团队，专注于网页设计、前端开发和视觉创意。下面是我们最近做的一些项目。',
  email: 'hello@example.com',
}

export const members = [
  {
    name: '成员 A',
    role: '前端开发',
    bio: '喜欢写代码、做交互，把想法变成能用的产品。',
    avatar: '🧑‍💻',
    github: 'https://github.com/',
  },
  {
    name: '成员 B',
    role: '视觉设计',
    bio: '负责配色、排版和插画，让作品看起来更舒服。',
    avatar: '🎨',
    github: 'https://github.com/',
  },
]

// 新增作品：复制一个 { ... } 块，改掉内容即可
// image 可以是网络图片地址，也可以把图片放进 public/images/ 后写成 '/images/xxx.png'
export const projects = [
  {
    title: '泊岸客房管理工作台',
    description: '酒店客房、预订入住、团队账务、保洁维修与财务对账工作台（课堂演示版）。',
    tags: ['开发', '数据库'],
    image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=60',
    link: '/boan/',
    author: 'kaakaakaa',
  },
  {
    title: '天气小助手',
    description: '一个简洁的天气查询网页，支持城市搜索和未来 7 天预报。',
    tags: ['开发'],
    image: 'https://images.unsplash.com/photo-1592210454359-9043f067919b?w=800&q=60',
    link: '#',
    author: '成员 A',
  },
  {
    title: '品牌视觉设计',
    description: '为一家咖啡店设计的 Logo、菜单和宣传海报。',
    tags: ['设计'],
    image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800&q=60',
    link: '#',
    author: '成员 B',
  },
  {
    title: '个人记账 App',
    description: '用 React 写的记账工具，数据保存在浏览器本地，附带图表统计。',
    tags: ['开发', '设计'],
    image: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=800&q=60',
    link: '#',
    author: '成员 A',
  },
  {
    title: '城市摄影集',
    description: '一组记录城市夜景的摄影作品和排版设计。',
    tags: ['设计'],
    image: 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?w=800&q=60',
    link: '#',
    author: '成员 B',
  },
]
