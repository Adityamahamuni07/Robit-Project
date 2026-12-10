
pipeline {
    agent any

    options {
        timestamps()
        skipDefaultCheckout(true)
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

        stage('Build Docker Images') {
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
    }

    post {
        success {
            echo 'SUCCESS: RobotShop Docker images built and pushed!'
        }

        failure {
            echo 'FAILED: Check the Jenkins Console Output.'
        }

        always {
            echo 'RobotShop CI pipeline completed.'
        }
    }
}
