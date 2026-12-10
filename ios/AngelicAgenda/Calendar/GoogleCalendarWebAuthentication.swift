import AuthenticationServices
import Foundation
import UIKit

@MainActor
final class GoogleCalendarWebAuthentication: NSObject, GoogleCalendarWebAuthenticationProtocol, ASWebAuthenticationPresentationContextProviding {
    private var session: ASWebAuthenticationSession?
    private var continuation: CheckedContinuation<URL, Error>?

    func authenticate(_ authorization: GoogleCalendarAuthorization) async throws {
        guard authorization.canAuthenticate, session == nil else { throw GoogleCalendarError.authorizationFailed }
        let callback = try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<URL, Error>) in
                guard !Task.isCancelled else { continuation.resume(throwing: CancellationError()); return }
                self.continuation = continuation
                let session = ASWebAuthenticationSession(url: authorization.authorizationUrl, callbackURLScheme: "angelicagenda") { [weak self] url, error in
                    Task { @MainActor in
                        if let url { self?.finish(.success(url)) }
                        else if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin { self?.finish(.failure(GoogleCalendarError.cancelled)) }
                        else { self?.finish(.failure(GoogleCalendarError.authorizationFailed)) }
                    }
                }
                session.presentationContextProvider = self
                self.session = session
                if !session.start() { finish(.failure(GoogleCalendarError.authorizationFailed)) }
            }
        } onCancel: {
            Task { @MainActor in self.session?.cancel(); self.finish(.failure(CancellationError())) }
        }
        try authorization.validateCallback(callback)
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            .first(where: { $0.activationState == .foregroundActive })?.windows.first(where: \.isKeyWindow) ?? ASPresentationAnchor()
    }

    private func finish(_ result: Result<URL, Error>) {
        let pending = continuation
        continuation = nil
        session = nil
        pending?.resume(with: result)
    }
}
