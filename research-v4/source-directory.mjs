// Curated official entry points for a human operator. No scraping, inferred licence,
// automatic lookup, downloaded material or publication rights.
const entries=[
 ['nlc','National Library of China','CN','https://www.nlc.cn/web/index.shtml'],
 ['nlkPortal','National Library of Korea','KR','https://www.nl.go.kr/NL/contents/N11000000000.do'],
 ['nokiaDesign','Nokia Design Archive / Aalto University','FI','https://nokiadesignarchive.aalto.fi/about.html'],
 ['siemensHistory','Siemens history and heritage','DE','https://www.siemens.com/en-us/company/history-heritage/'],
 ['samsungManuals','Samsung manuals','KR','https://www.samsung.com/us/support/downloads/'],
 ['sonyManuals','Sony mobile manuals','JP','https://www.sony.co.uk/electronics/support/mobile-phones-tablets-mobile-phones/manuals'],
 ['huaweiManuals','Huawei manuals','CN','https://consumer.huawei.com/en/support/manual-list/'],
 ['mobileMuseum','Mobile Phone Museum','GB','https://www.mobilephonemuseum.com/catalogue']
];
export const manualSourceDirectory=Object.freeze(entries.map(([id,name,country,url])=>Object.freeze({id,name,country,url,mode:'manual_reference',downloadApproved:false})));
