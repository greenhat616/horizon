export const zhCN = {
  // Navigation & ARIA
  "nav.main": "主导航",
  "nav.mobile": "移动端导航",
  "nav.toc": "文章目录",
  "nav.tocTitle": "- 目录 -",
  "nav.postPager": "上下篇文章导航",
  "nav.pagination": "分页导航",
  "nav.newerPost": "较新的文章",
  "nav.olderPost": "较旧的文章",
  "nav.newest": "已是最新",
  "nav.oldest": "已是最旧",
  "aria.toggleDarkMode": "切换深色模式",
  "aria.backToTop": "回到顶部",
  "aria.prevPage": "上一页",
  "aria.nextPage": "下一页",
  "aria.openMenu": "打开导航菜单",

  // Pages
  "page.archiveTitle": "文章",
  "page.archiveDescription": "文章归档",
  "page.archivePageTitle": "文章 — 第 {page} 页",
  "page.categoriesTitle": "分类",
  "page.categoriesDescription": "所有分类",
  "page.categoriesCount": "共 {count} 个分类",
  "page.categoryTitle": "分类：{name}",
  "page.categoryDescription": '分类 "{name}" 下的全部文章',
  "page.tagsTitle": "标签",
  "page.tagsDescription": "所有标签",
  "page.tagsCount": "共 {count} 个标签",
  "page.tagTitle": "标签：{name}",
  "page.tagDescription": '标签 "{name}" 下的全部文章',
  "page.friendsTitle": "朋友们",
  "page.friendsDescription": "博主的朋友们",
  "page.notFoundTitle": "404 — 页面不存在",
  "page.notFoundDescription": "你访问的页面不存在",
  "page.notFoundMessage": "你访问的页面不存在。",
  "page.backHome": "返回首页",

  // Post metadata & notices
  "post.draft": "草稿",
  "post.outdatedPrefix": "本文最后更新于",
  "post.outdatedSuffix": "，部分内容可能已经过时，请注意甄别。",
  "post.licenseTitle": "文章标题：",
  "post.licenseUrl": "文章地址：",
  "post.licensePrefix": "本文采用 ",
  "post.licenseSuffix": " 进行许可。",
  "post.licenseCcByNcSa4":
    "知识共享署名-非商业性使用-相同方式共享 4.0 国际许可协议",
  "post.licenseCcBy4": "知识共享署名 4.0 国际许可协议",
  "post.licenseMit": "MIT 许可证",
  "post.copywritingPrefix": "文本排版遵循 ",
  "post.copywritingGuide": "中文文案排版指北",
  "post.copywritingSuffix":
    "；允许自由转载和修改，但请务必标明文章来源且不得运用于商业目的并以相同方式分享（不得破坏排版格式）。",

  // Reading time units (approved default: localized Chinese units for zh-CN)
  "readingTime.minuteSingular": "分钟",
  "readingTime.minutePlural": "分钟",
  "readingTime.secondSingular": "秒",
  "readingTime.secondPlural": "秒",

  // Comments
  "comments.closed": "评论已关闭",
  "comments.loading": "评论区加载中…",
  "comments.loadFailed": "评论区加载失败，请检查网络后重试。",
  "comments.reloading": "评论区重新加载中…",
  "comments.retry": "点击重试",
  "comments.placeholder": "写下你的想法，支持 Markdown 语法…",
  "comments.noComment": "暂无评论，欢迎留下你的想法",

  // Code cards
  "codeCard.copy": "复制代码",
  "codeCard.copyCommandsOnly": "仅复制命令",
  "codeCard.copyCommandsTitle": "仅复制命令（跳过输出与提示符）",
  "codeCard.copied": "已复制",
} as const;

export type I18nKey = keyof typeof zhCN;
export type I18nDictionary = Record<I18nKey, string>;
