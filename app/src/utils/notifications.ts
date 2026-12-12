export async function askPermission() {
  if (!('Notification' in window)) throw Error('현재 브라우저에서 데스크톱 알림을 지원하지 않습니다.')
  if ((await Notification.requestPermission()) !== 'granted')
    throw Error('브라우저의 사이트 설정에서 알림 권한을 허용하세요.')
}
export function notifyTimerFinished() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try {
    new Notification('실랜디 30', {
      body: '설정한 시간이 끝났습니다. 풀이를 마무리하세요.',
      tag: 'solandi-end',
    })
  } catch {
    /* Some mobile browsers require a service worker. */
  }
}
