/** www.ziftbase.com/yemilo → ziftbase.com/yemilo. İki adresten açılırsa tarayıcı kayıtları ikiye bölerdi. */
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = 'https:';
    url.hostname = 'ziftbase.com';
    return Response.redirect(url.href, 301);
  },
};
