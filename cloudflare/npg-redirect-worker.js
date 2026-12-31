const guideUrl = 'https://gruntzmapper.com/new-player-guide';

export default {
  fetch() {
    return Response.redirect(guideUrl, 301);
  },
};
