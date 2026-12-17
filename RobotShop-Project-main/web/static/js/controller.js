(function(angular) {
    'use strict';

    var robotshop = angular.module('robotshop', ['ngRoute'])

    // Share user between controllers
    robotshop.factory('currentUser', function($http) {
        var data = {
            uniqueid: '',
            user: {},
            cart: {
                total: 0
            }
        };

        // Restore an existing login session before controllers start.
        data.ready = $http({
            url: '/api/user/session',
            method: 'GET'
        }).then((res) => {
            data.user = res.data.user;
            data.uniqueid = res.data.user.name;
        }).catch((e) => {
            // 401 means the visitor is not logged in.
            data.user = {};
            data.uniqueid = '';
        });

        return data;
    });

    robotshop.config(['$routeProvider', '$locationProvider', ($routeProvider, $locationProvider) => {
        $routeProvider.when('/', {
            redirectTo: '/login'
        }).when('/search/:text', {
            templateUrl: 'search.html',
            controller: 'searchform',
            resolve: {
                sessionReady: ['currentUser', function(currentUser) {
                    return currentUser.ready;
                }]
            }
        }).when('/product/:sku', {
            templateUrl: 'product.html',
            controller: 'productform',
            resolve: {
                sessionReady: ['currentUser', function(currentUser) {
                    return currentUser.ready;
                }]
            }
        }).when('/login', {
            templateUrl: 'login.html',
            controller: 'loginform',
            resolve: {
                sessionReady: ['currentUser', function(currentUser) {
                    return currentUser.ready;
                }]
            }
        }).when('/cart', {
            templateUrl: 'cart.html',
            controller: 'cartform',
            resolve: {
                sessionReady: ['currentUser', function(currentUser) {
                    return currentUser.ready;
                }]
            }
        }).when('/shipping', {
            templateUrl: 'shipping.html',
            controller: 'shipform',
            resolve: {
                sessionReady: ['currentUser', function(currentUser) {
                    return currentUser.ready;
                }]
            }
        }).when('/payment', {
            templateUrl: 'payment.html',
            controller: 'paymentform',
            resolve: {
                sessionReady: ['currentUser', function(currentUser) {
                    return currentUser.ready;
                }]
            }
        }).otherwise({
            redirectTo: '/'
        });

        // needed for URL rewrite hash
        $locationProvider.html5Mode(true);
    }]);

    // clear template fragment cache, development
    // TODO - disable this later
    robotshop.run(function($rootScope, $templateCache) {
        $rootScope.$on('$viewContentLoaded', function() {
            console.log('>>> clearing cache');
            $templateCache.removeAll();
        });

        // Instana EUM
        // may not be loaded so check for ineum object
        $rootScope.$on('$routeChangeSuccess', (event, next, current) => {
            if(typeof ineum !== 'undefined') {
                //console.log('route change', event, next, current);
                ineum('page', next.loadedTemplateUrl);
            }
        });
    });

    robotshop.controller('shopform', function($scope, $http, $location, currentUser) {
        $scope.data = {};

        $scope.data.uniqueid = 'foo';
        $scope.data.categories = [];
        $scope.data.products = {};
        $scope.data.searchText = '';

        // Share login state with the sidebar.
        $scope.currentUser = currentUser;

        // Logout and destroy the server-side session.
        $scope.logout = function() {
            $http({
                url: '/api/user/logout',
                method: 'POST'
            }).then(() => {
                currentUser.user = {};
                currentUser.uniqueid = '';
                $scope.$broadcast('userLoggedOut');
                $location.path('/login');
            }).catch((e) => {
                console.log('Logout failed:', e);
            });
        };

        // empty cart
        $scope.data.cart = {
            total: 0
        };

        $scope.getProducts = function(category) {
            if($scope.data.products[category]) {
                $scope.data.products[category] = null;
            } else {
                $http({
                    url: '/api/catalogue/products/' + category,
                    method: 'GET'
                }).then((res) => {
                    $scope.data.products[category] = res.data;
                }).catch((e) => {
                    console.log('ERROR', e);
                });
            }
        };

        $scope.search = function() {
            if($scope.data.searchText) {
                $location.url('/search/' + $scope.data.searchText);
                $scope.data.searchText = '';
            }
        };

        function getCategories() {
            $http({
                url: '/api/catalogue/categories',
                method: 'GET'
            }).then((res) => {
                $scope.data.categories = res.data;
                console.log('categories loaded');
            }).catch((e) => {
                console.log('ERROR', e);
            });
        }

        // unique id for cart etc
        function getUniqueid() {
            return new Promise((resolve, reject) => {
            $http({
                url: '/api/user/uniqueid',
                method: 'GET'
            }).then((res) => {
                resolve(res.data.uuid);
            }).catch((e) => {
                console.log('ERROR', e);
                reject(e);
            });
        });
        }

        // init
        console.log('shopform starting...');
        getCategories();

        // Wait until session restoration completes
        currentUser.ready.then(function() {

            if (currentUser.uniqueid) {
                console.log('Existing login session restored');

                $scope.data.uniqueid = currentUser.uniqueid;

                if (typeof ineum !== 'undefined') {
                    ineum('user', currentUser.uniqueid,
                        currentUser.user.name, currentUser.user.email);
                    ineum('meta', 'environment', 'production');
                    ineum('meta', 'variant', 'normal price');
                }

            } else {
                console.log('No login session, generating anonymous uniqueid');

                getUniqueid().then((id) => {
                    $scope.$applyAsync(function() {
                        $scope.data.uniqueid = id;
                        currentUser.uniqueid = id;

                        if (typeof ineum !== 'undefined') {
                            ineum('user', id);
                            ineum('meta', 'environment', 'production');
                            ineum('meta', 'variant', 'normal price');
                        }
                    });
                }).catch((e) => {
                    console.log('ERROR', e);
                });
            }

        }).catch((e) => {
            console.log('Session restoration error:', e);
        });

        // watch for login
        $scope.$watch(() => { return currentUser.uniqueid; }, (newVal, oldVal) => {
            if(newVal !== oldVal) {
                $scope.data.uniqueid = currentUser.uniqueid;
                if(typeof ineum !== 'undefined') {
                    if(! currentUser.uniqueid.startsWith('anonymous')) {
                        console.log('Setting user details', currentUser);
                        ineum('user', currentUser.uniqueid, currentUser.user.name, currentUser.user.email);
                    }
                }
            }
        });

        // watch for cart changes
        $scope.$watch(() => { return currentUser.cart.total; }, (newVal, oldVal) => {
            if(newVal !== oldVal) {
                $scope.data.cart = currentUser.cart;
            }
        });
    });

    robotshop.controller('searchform', function($scope, $http, $routeParams) {
        $scope.data = {};
        $scope.data.searchResults = [];

        function search(text) {
            if(text) {
                $http({
                    url: '/api/catalogue/search/' + text,
                    method: 'GET'
                }).then((res) => {
                    console.log('search results', res.data);
                    $scope.data.searchResults = res.data;
                }).catch((e) => {
                    console.log('ERROR', e);
                });
            }
        }

        var text = $routeParams.text;
        console.log('search init with', text);
        search(text);
    });

    robotshop.controller('productform', function($scope, $http, $routeParams, $timeout, currentUser) {
        $scope.data = {};
        $scope.data.message = ' ';
        $scope.data.product = {};
        $scope.data.rating = {};
        $scope.data.rating.avg_rating = 0;
        $scope.data.quantity = 1;

        $scope.addToCart = function() {
            var url = '/api/cart/add/' + currentUser.uniqueid + '/' + $scope.data.product.sku + '/' + $scope.data.quantity;
            console.log('addToCart', url);
            $http({
                url: url,
                method: 'GET'
            }).then((res) => {
                console.log('cart', res.data);
                currentUser.cart = res.data;
                $scope.data.message = 'Added to cart';
                $timeout(clearMessage, 3000);
            }).catch((e) => {
                console.log('ERROR', e);
                $scope.data.message = 'ERROR ' + e;
                $timeout(clearMessage, 3000);
            });
        };

        $scope.rateProduct = function(score) {
            console.log('rate product', $scope.data.product.sku, score);
            var url = '/api/ratings/api/rate/' + $scope.data.product.sku + '/' + score;
            $http({
                url: url,
                method: 'PUT'
            }).then((res) => {
                $scope.data.message = 'Thank you for your feedback';
                $timeout(clearMessage, 3000);
                loadRating($scope.data.product.sku);
            }).catch((e) => {
                console.log('ERROR', e);
            });
        };
        
        $scope.glowstan = function(vote, val) {
            console.log('glowstan', vote);
            var idx = vote;
            while(idx > 0) {
                document.getElementById('vote-' + idx).style.opacity = val;
                idx--;
            }
        };

        function loadProduct(sku) {
            $http({
                url: '/api/catalogue/product/' + sku,
                method: 'GET'
            }).then((res) => {
                $scope.data.product = res.data;
            }).catch((e) => {
                console.log('ERROR', e);
            });
        }

        function loadRating(sku) {
            $http({
                url: '/api/ratings/api/fetch/' + sku,
                method: 'GET'
            }).then((res) => {
                $scope.data.rating = res.data;
            }).catch((e) => {
                console.log('ERROR', e);
            });
        }

        function clearMessage() {
            console.log('clear message');
            $scope.data.message = ' ';
        }
        
        loadProduct($routeParams.sku);
        loadRating($routeParams.sku);
    });

    robotshop.controller('cartform', function($scope, $http, $location, currentUser) {
        $scope.data = {};
        $scope.data.cart = {};
        $scope.data.cart.total = 0;
        $scope.data.uniqueid = currentUser.uniqueid;

        $scope.buy = function() {
            $location.url('/shipping');
        };
        
        $scope.change = function(sku, qty) {
            // update the cart
            var url = '/api/cart/update/' + $scope.data.uniqueid + '/' + sku + '/' + qty;
            console.log('change', url);
            $http({
                url: url,
                method: 'GET'
            }).then((res) => {
                $scope.data.cart = res.data;
                currentUser.cart = res.data;
            }).catch((e) => {
                console.log('ERROR', e);
            });
        };

        function loadCart(id) {
            $http({
                url: '/api/cart/cart/' + id,
                method: 'GET'
            }).then((res) => {
                var cart = res.data;
                // remove shipping - last item in cart
                if(cart.items[cart.items.length - 1].sku == 'SHIP') {
                    $http({
                        url: '/api/cart/update/' + id + '/SHIP/0',
                        method: 'GET'
                    }).then((res) => {
                        currentUser.cart = res.data;
                        $scope.data.cart = res.data;
                    }).catch((e) => {
                        console.log('ERROR', e);
                    });
                } else {
                    $scope.data.cart = cart;
                }
            }).catch((e) => {
                console.log('ERROR', e);
            });
        }

        loadCart($scope.data.uniqueid);
        console.log('cart init');
    });

    robotshop.controller('shipform', function($scope, $http, $location, currentUser) {
        $scope.data = {};
        $scope.data.countries = [];
        $scope.data.selectedCountry = '';
        $scope.data.selectedLocation = '';
        $scope.data.disableCity = true;
        $scope.data.disableCalc = true;
        $scope.data.shipping = '';

        $scope.calcShipping = function() {
            console.log('calc uuid', uuid);
            $http({
                url: '/api/shipping/calc/' + uuid,
                method: 'GET'
            }).then((res) => {
                console.log('shipping data', res.data);
                $scope.data.shipping = res.data;
                $scope.data.shipping.location = $scope.data.selectedCountry.name + ' ' + autoLocation;
            }).catch((e) => {
                console.log('ERROR', e);
            });
        };

        $scope.confirmShipping = function() {
            console.log('shipping confirmed');
            $http({
                url: '/api/shipping/confirm/' + currentUser.uniqueid,
                method: 'POST',
                data: $scope.data.shipping
            }).then((res) => {
                // go to final confirmation
                console.log('confirm cart', res.data);
                // save new cart
                currentUser.cart = res.data;
                $location.url('/payment');
            }).catch((e) => {
                console.log('ERROR', e);
            });
        };

        $scope.countryChanged = function() {
            console.log('selected', $scope.data.selectedCountry);
            if($scope.data.selectedCountry) {
                $scope.data.disableCity = false;
            }
            $scope.data.selectedLocation = '';
            $scope.data.disableCalc = true;
            $scope.data.shipping = '';
        };

        // auto-complete
        var autoLocation;
        var uuid;

        function loadCodes() {
            $http({
                url: '/api/shipping/codes',
                method: 'GET'
            }).then((res) => {
                $scope.data.countries = res.data;
            }).catch((e) => {
                console.log('ERROR', e);
            });
        }
        
        function buildauto() {
            autoLocation = new autoComplete({
                selector: 'input[id=location]',
                source: (term, suggest) => {
                    console.log('autocomplete', term);
                    $scope.data.disableCalc = true;
                    $http({
                        url: '/api/shipping/match/' + $scope.data.selectedCountry.code + '/' + term,
                        method: 'GET'
                    }).then((res) => {
                        console.log('suggest', res.data);
                        suggest(res.data);
                    }).catch((e) => {
                        console.log('ERROR', e);
                    });
                },
                renderItem: (item, search) => {
                    console.log('render', item, search);
                    return '<div class="autocomplete-suggestion" loc-uuid="' + item.uuid + '" data-val="' + item.name + '">' + item.name + '</div>';
                },
                onSelect: (e, term, item) => {
                    console.log('select', term, item);
                    uuid = item.getAttribute('loc-uuid');
                    autoLocation = item.getAttribute('data-val');
                    $scope.data.disableCalc = false;
                    $scope.data.shipping = '';
                    // synchronise angular
                    $scope.$apply();
                }
            });
        }

        console.log('shipform init');
        loadCodes();
        buildauto();
    });

    robotshop.controller('paymentform', function($scope, $http, currentUser) {
        $scope.data = {};
        $scope.data.message = ' ';
        $scope.data.buttonDisabled = false;
        $scope.data.cont = false;
        $scope.data.uniqueid = currentUser.uniqueid;
        $scope.data.cart = currentUser.cart;

        $scope.pay = function() {
            $scope.data.buttonDisabled = true;
            $http({
                url: '/api/payment/pay/' + $scope.data.uniqueid,
                method: 'POST',
                data: $scope.data.cart
            }).then((res) => {
                console.log('order', res.data);
                $scope.data.message = 'Order placed ' + res.data.orderid;
                // clear down cart
                $scope.data.cart = {
                    total: 0,
                    items: []
                };
                currentUser.cart = $scope.data.cart;
                $scope.data.cont = true;
            }).catch((e) => {
                console.log('ERROR', e);
                $scope.data.message = 'ERROR placing order';
                $scope.data.buttonDisabled = false;
            });
        };

        console.log('paymentform init');
    });

    robotshop.controller('loginform', function($scope, $http, $location, currentUser) {
        $scope.data = {};
        $scope.data.login = {
            name: '',
            password: ''
        };
        $scope.data.register = {
            name: '',
            email: '',
            password: '',
            password2: ''
        };
        $scope.data.message = '';
        $scope.data.user = {};
        $scope.data.showRegister = false;

        // Clear old account details immediately after logout.
        $scope.$on('userLoggedOut', function() {
            $scope.data.user = {};
            $scope.data.orderHistory = [];
            $scope.data.message = '';
            $scope.data.showRegister = false;
        });

        $scope.login = function() {
            $scope.data.message = '';

            if (!$scope.data.login.name.trim() || !$scope.data.login.password) {
                $scope.data.message = 'Please enter both name and password';
                return;
            }

            $http({
                url: '/api/user/login',
                method: 'POST',
                data: {
                    name: $scope.data.login.name,
                    password: $scope.data.login.password
                }
            }).then((res) => {
                var oldId = currentUser.uniqueid;
                $scope.data.user = res.data;
                $scope.data.user.password = '';
                $scope.data.login.password = '';
                currentUser.user = $scope.data.user;
                currentUser.uniqueid = $scope.data.user.name;
                // login OK move cart across
                $http({
                    url: '/api/cart/rename/' + oldId + '/' + $scope.data.user.name,
                    method: 'GET'
                }).then((res) => {
                    console.log('cart moved OK');
                }).catch((e) => {
                    // 404 is OK as cart might not exist yet
                    console.log('ERROR', e);
                });
                loadHistory(currentUser.user.name);
                // Stay on login page to show the logged-in account details.
            }).catch((e) => {
                console.log('ERROR', e);
                $scope.data.message = 'ERROR ' + e.data;
                $scope.data.login.password = '';
            });
        };

        $scope.register = function() {
            $scope.data.message = '';

            $scope.data.register.name = $scope.data.register.name.trim();
            $scope.data.register.email = $scope.data.register.email.trim();

            if (!$scope.data.register.name ||
                !$scope.data.register.email ||
                !$scope.data.register.password ||
                !$scope.data.register.password2) {
                $scope.data.message = 'Please fill all registration fields';
                return;
            }

            if ($scope.data.register.password !== $scope.data.register.password2) {
                $scope.data.message = 'Passwords do not match';
                $scope.data.register.password = '';
                $scope.data.register.password2 = '';
                return;
            }

            $http({
                url: '/api/user/register',
                method: 'POST',
                data: {
                    name: $scope.data.register.name,
                    email: $scope.data.register.email,
                    password: $scope.data.register.password
                }
            }).then((res) => {
                $scope.data.user = {
                    name: $scope.data.register.name,
                    email: $scope.data.register.email
                };
                $scope.data.register.password = $scope.data.register.password2 = '';
                currentUser.user = $scope.data.user;
                currentUser.uniqueid = $scope.data.user.name;
                // Stay on login page to show the logged-in account details.
            }).catch((e) => {
                console.log('ERROR', e);
                $scope.data.message = 'ERROR ' + e.data;
                $scope.data.register.password = $scope.data.register.password2 = '';
            });
        };

        function loadHistory(id) {
            $http({
                url: '/api/user/history/' + id,
                method: 'GET'
            }).then((res) => {
                console.log('history', res.data);
                $scope.data.orderHistory = res.data.history;
            }).catch((e) => {
                console.log('ERROR', e);
            });
        }

        console.log('loginform init');
        if (currentUser.uniqueid && currentUser.user.name) {
            $scope.data.user = currentUser.user;
            loadHistory(currentUser.user.name);
            // Stay on login page to show the logged-in account details.
        }
    });

}) (window.angular);
