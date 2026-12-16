
pipeline {
    agent any

    options {
        timestamps()
        skipDefaultCheckout(true)
    }

    parameters {
        choice(
            name: 'ACTION',
            choices: [
                'DEPLOY_WEB_SERVICE',
                'DEPLOY_PAYMENT',
                'BUILD_AND_DEPLOY_WEB',
                 'BUILD_AND_DEPLOY_USER'
               ],
            description: 'Choose the Jenkins pipeline action'
        )
    }
    environment {
        IMAGE_TAG = "${BUILD_NUMBER}"
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
                echo 'GitHub checkout successful'
            }
        }

        stage('Deploy Payment Service') {
            when {
                expression {
                    params.ACTION == 'DEPLOY_PAYMENT'
                }
            }
            steps {
                dir('RobotShop-Project-main') {
                    withEnv(['KUBECONFIG=/var/lib/jenkins/.kube/config']) {
                        sh '''
                            set -e

                            echo "Deploying only RobotShop payment..."

                            kubectl apply \
                              -f K8s-manifests-production/payment/payment-deployment.yaml

                            kubectl rollout status \
                              deployment/payment \
                              -n robotshop \
                              --timeout=180s

                            echo "Checking payment Deployment..."
                            kubectl get deployment payment -n robotshop
                            kubectl get pods -n robotshop -l app=payment

                            echo "Payment deployment completed."
                        '''
                    }
                }
            }
        }

        stage('Deploy Web NodePort Service') {
            when {
                expression {
                    params.ACTION == 'DEPLOY_WEB_SERVICE'
                }
            }
            steps {
                dir('RobotShop-Project-main') {
                    withEnv(['KUBECONFIG=/var/lib/jenkins/.kube/config']) {
                        sh '''
                            set -e

                            echo "Deploying only the RobotShop web Service..."

                            kubectl apply \
                              -f K8s-manifests-production/web/web-service.yaml

                            echo "Verifying web Service..."

                            kubectl get svc web -n robotshop -o wide
                            kubectl get endpoints web -n robotshop

                            echo "Web NodePort Service deployment completed."
                        '''
                    }
                }
            }
        }
         stage('Build RobotShop User Image') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_DEPLOY_USER'
                }
            }
            steps {
                dir('RobotShop-Project-main') {
                    withCredentials([
                        usernamePassword(
                            credentialsId: 'dockerhub-creds',
                            usernameVariable: 'DOCKERHUB_USER',
                            passwordVariable: 'DOCKERHUB_TOKEN'
                        )
                    ]) {
                        sh '''
                            set -e

                            docker build \
                              -f docker/Dockerfile.node \
                              --build-arg APP_DIR=user \
                              -t "$DOCKERHUB_USER/robotshop-user:$IMAGE_TAG" .

                            docker image inspect \
                              "$DOCKERHUB_USER/robotshop-user:$IMAGE_TAG" \
                              > /dev/null
                        '''
                    }
                }
            }
        }


        stage('Push RobotShop User Image') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_DEPLOY_USER'
                }
            }
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-creds',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {
                    sh '''
                        set -e

                        echo "Logging in to Docker Hub..."

                        printf '%s' "$DOCKERHUB_TOKEN" |
                          docker login \
                            -u "$DOCKERHUB_USER" \
                            --password-stdin

                        docker push \
                          "$DOCKERHUB_USER/robotshop-user:$IMAGE_TAG"

                        docker logout

                        echo "User image pushed successfully."
                    '''
                }
            }
        }

        stage('Deploy RobotShop User') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_DEPLOY_USER'
                }
            }
            steps {
                dir('RobotShop-Project-main') {
                    withEnv(['KUBECONFIG=/var/lib/jenkins/.kube/config']) {
                        sh '''
                            set -e

                            echo "Deploying RobotShop User service..."

                            kubectl set image deployment/user \
                              user="aditya9023/robotshop-user:$IMAGE_TAG" \
                              -n robotshop

                            kubectl rollout status deployment/user \
                              -n robotshop \
                              --timeout=180s

                            kubectl get deployment user -n robotshop
                            kubectl get pods -n robotshop -l app=user

                            echo "RobotShop User deployment completed."
                        '''
                    }
                }
            }
        }

        stage('Build Docker Images') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_PUSH'
                }
            }
            steps {
                dir('RobotShop-Project-main') {
                    withCredentials([
                        usernamePassword(
                            credentialsId: 'dockerhub-creds',
                            usernameVariable: 'DOCKERHUB_USER',
                            passwordVariable: 'DOCKERHUB_TOKEN'
                        )
                    ]) {
                        sh '''
                            set -e

                            echo "Building RobotShop images..."

                            docker build \
                              -f docker/Dockerfile.node \
                              --build-arg APP_DIR=cart \
                              -t "$DOCKERHUB_USER/cart:$IMAGE_TAG" .

                            docker build \
                              -f docker/Dockerfile.node \
                              --build-arg APP_DIR=catalogue \
                              -t "$DOCKERHUB_USER/catalogue:$IMAGE_TAG" .

                            docker build \
                              -f docker/Dockerfile.node \
                              --build-arg APP_DIR=user \
                              -t "$DOCKERHUB_USER/user:$IMAGE_TAG" .

                            docker build \
                              -f docker/Dockerfile.payment \
                              -t "$DOCKERHUB_USER/payment:$IMAGE_TAG" .

                            docker build \
                              -f docker/Dockerfile.dispatch \
                              -t "$DOCKERHUB_USER/dispatch:$IMAGE_TAG" .

                            docker build \
                              -f docker/Dockerfile.ratings \
                              -t "$DOCKERHUB_USER/ratings:$IMAGE_TAG" .

                            docker build \
                              -f docker/Dockerfile.shipping \
                              -t "$DOCKERHUB_USER/shipping:$IMAGE_TAG" .

                            echo "All seven image builds completed."
                        '''
                    }
                }
            }
        }

        stage('Verify Docker Images') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_PUSH'
                }
            }
            steps {
                dir('RobotShop-Project-main') {
                    withCredentials([
                        usernamePassword(
                            credentialsId: 'dockerhub-creds',
                            usernameVariable: 'DOCKERHUB_USER',
                            passwordVariable: 'DOCKERHUB_TOKEN'
                        )
                    ]) {
                        sh '''
                            set -e

                            for SERVICE in cart catalogue user payment dispatch ratings shipping
                            do
                                docker image inspect \
                                  "$DOCKERHUB_USER/$SERVICE:$IMAGE_TAG" \
                                  > /dev/null

                                echo "$SERVICE image verified"
                            done
                        '''
                    }
                }
            }
        }

        stage('Docker Hub Login and Push') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_PUSH'
                }
            }
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-creds',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {
                    sh '''
                        set -e

                        printf '%s' "$DOCKERHUB_TOKEN" |
                          docker login \
                            -u "$DOCKERHUB_USER" \
                            --password-stdin

                        for SERVICE in cart catalogue user payment dispatch ratings shipping
                        do
                            docker push \
                              "$DOCKERHUB_USER/$SERVICE:$IMAGE_TAG"

                            echo "$SERVICE image pushed successfully"
                        done

                        docker logout
                    '''
                }
            }
        }

        stage('Build RobotShop Web Image') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_DEPLOY_WEB'
                }
            }
            steps {
                dir('RobotShop-Project-main') {
                    sh '''
                        set -e

                        echo "Building only RobotShop web image..."

                        docker build \
                          -t aditya9023/robotshop-web:v2 \
                          -f web/Dockerfile \
                          web

                        docker image inspect \
                          aditya9023/robotshop-web:v2 > /dev/null

                        echo "Web image built and verified."
                    '''
                }
            }
        }

        stage('Push RobotShop Web Image') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_DEPLOY_WEB'
                }
            }
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-creds',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {
                    sh '''
                        set -e

                        if [ "$DOCKERHUB_USER" != "aditya9023" ]; then
                            echo "ERROR: Docker Hub username does not match image owner."
                            exit 1
                        fi

                        echo "Logging in to Docker Hub..."

                        printf '%s' "$DOCKERHUB_TOKEN" |
                          docker login \
                            -u "$DOCKERHUB_USER" \
                            --password-stdin

                        docker push aditya9023/robotshop-web:v2

                        docker logout

                        echo "Web image pushed successfully."
                    '''
                }
            }
        }

        stage('Deploy RobotShop Web v2') {
            when {
                expression {
                    params.ACTION == 'BUILD_AND_DEPLOY_WEB'
                }
            }
            steps {
                dir('RobotShop-Project-main') {
                    withEnv(['KUBECONFIG=/var/lib/jenkins/.kube/config']) {
                        sh '''
                            set -e

                            echo "Deploying only RobotShop web..."

                            kubectl apply \
                              -f K8s-manifests-production/web/web-deployment.yaml

                            kubectl rollout status \
                              deployment/web \
                              -n robotshop \
                              --timeout=180s

                            echo "Checking web Deployment..."
                            kubectl get deployment web -n robotshop
                            kubectl get pods -n robotshop -l app=web

                            echo "Testing frontend routes..."

                            for path in / /cart /login; do
    echo "Testing $path"
    curl -f --connect-timeout 5 --max-time 15 --retry 3 --retry-connrefused \
    "http://localhost:30080$path" -o /dev/null
done



                            echo "RobotShop web deployment completed."
                        '''
                    }
                }
            }
        }


    }
    post {
        success {
            echo 'SUCCESS: RobotShop pipeline action completed!'
        }

        failure {
            echo 'FAILED: Check the Jenkins Console Output.'
        }

        always {
            echo 'RobotShop CI pipeline completed.'
        }
    }
}
