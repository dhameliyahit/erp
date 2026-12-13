export const environment = {
  production: false,
  api_base_url:
    typeof window !== 'undefined' && window.location.port === '4200'
      ? `${window.location.protocol}//${window.location.hostname}:4000`
      : '',
};
